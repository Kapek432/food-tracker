import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { asyncHandler, HttpError } from "../middleware/error.js";
import { diaryCopySchema, diaryEntrySchema, diaryEntryPatchSchema } from "../schemas/index.js";
import { bestPricePerGram, macrosForItem, normalizeDate, roundMacros, scaleMacros, sumMacros } from "../lib/calc.js";

const router = Router();

const diaryInclude = {
  meal: {
    include: {
      items: {
        include: {
          product: { include: { prices: true } },
        },
      },
    },
  },
  items: {
    include: {
      product: { include: { prices: true } },
    },
  },
} as const;

function computeEntryTotals(entry: any) {
  const macroList: any[] = [];
  let cost = 0;
  let costKnown = true;

  if (entry.meal) {
    const items = entry.meal.items as any[];
    const portions = entry.meal.prepPortions || 1;
    const factor = (entry.portions || 1) / portions;
    const mealMacros = sumMacros(
      items.map((it) =>
        macrosForItem(it.grams, {
          caloriesPer100g: it.product.caloriesPer100g,
          proteinPer100g: it.product.proteinPer100g,
          fatPer100g: it.product.fatPer100g,
          carbsPer100g: it.product.carbsPer100g,
        }),
      ),
    );
    macroList.push(scaleMacros(mealMacros, factor));
    let mealCost = 0;
    for (const it of items) {
      const pg = bestPricePerGram(it.product.prices ?? []);
      if (pg === null) {
        costKnown = false;
      } else {
        mealCost += pg * it.grams;
      }
    }
    cost += mealCost * factor;
  }

  for (const it of (entry.items ?? []) as any[]) {
    macroList.push(
      macrosForItem(it.grams, {
        caloriesPer100g: it.product.caloriesPer100g,
        proteinPer100g: it.product.proteinPer100g,
        fatPer100g: it.product.fatPer100g,
        carbsPer100g: it.product.carbsPer100g,
      }),
    );
    const pg = bestPricePerGram(it.product.prices ?? []);
    if (pg === null) {
      costKnown = false;
    } else {
      cost += pg * it.grams;
    }
  }

  return {
    macros: sumMacros(macroList),
    cost: costKnown ? cost : null,
  };
}

function mergeIngredientLines(lines: { productId: number; grams: number }[]): { productId: number; grams: number }[] {
  const map = new Map<number, number>();
  for (const { productId, grams } of lines) {
    map.set(productId, (map.get(productId) ?? 0) + grams);
  }
  return Array.from(map.entries())
    .map(([productId, grams]) => ({
      productId,
      grams: Math.round(grams * 10) / 10,
    }))
    .filter((x) => x.grams > 0);
}

function buildIngredientLines(entry: any): { productId: number; grams: number }[] {
  const lines: { productId: number; grams: number }[] = [];
  if (entry.meal) {
    const portions = entry.meal.prepPortions || 1;
    const factor = (entry.portions || 1) / portions;
    for (const it of entry.meal.items ?? []) {
      lines.push({ productId: it.productId, grams: it.grams * factor });
    }
  }
  for (const it of entry.items ?? []) {
    lines.push({ productId: it.productId, grams: it.grams });
  }
  return mergeIngredientLines(lines);
}

function serializeEntry(entry: any, totals = computeEntryTotals(entry)) {
  const ingredientLines = buildIngredientLines(entry);
  return {
    id: entry.id,
    date: entry.date,
    mealLabel: entry.mealLabel,
    mealId: entry.mealId,
    portions: entry.portions,
    meal: entry.meal
      ? {
          id: entry.meal.id,
          name: entry.meal.name,
          ingredientNames: entry.meal.items.map((item: any) => item.product.name),
          prepPortions: entry.meal.prepPortions,
        }
      : null,
    ingredientLines,
    stockUsed: Boolean(entry.pantryUsage),
    items: (entry.items ?? []).map((it: any) => ({
      id: it.id,
      productId: it.productId,
      product: {
        id: it.product.id,
        name: it.product.name,
        caloriesPer100g: it.product.caloriesPer100g,
        proteinPer100g: it.product.proteinPer100g,
        fatPer100g: it.product.fatPer100g,
        carbsPer100g: it.product.carbsPer100g,
      },
      grams: it.grams,
    })),
    totals: {
      macros: roundMacros(totals.macros),
      cost: totals.cost === null ? null : Math.round(totals.cost * 100) / 100,
    },
  };
}

function serializeDay(date: string, entries: any[]) {
  // Round the daily sum once, as in the statistics and budget views.
  const totals = entries.map(computeEntryTotals);
  const serialized = entries.map((entry, index) => serializeEntry(entry, totals[index]));
  const dayMacros = sumMacros(totals.map((entry) => entry.macros));
  const dayCost = totals.reduce(
    (acc: number | null, entry) => {
      if (acc === null || entry.cost === null) return null;
      return acc + entry.cost;
    },
    0 as number | null,
  );
  return {
    date,
    entries: serialized,
    totals: {
      macros: roundMacros(dayMacros),
      cost: dayCost === null ? null : Math.round(dayCost * 100) / 100,
    },
  };
}

function localToday() {
  const d = new Date();
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
}

type FullEntry = Prisma.DiaryEntryGetPayload<{ include: typeof diaryInclude }>;
const usageSchema = z.array(z.object({ id: z.number().int().positive(), grams: z.number().finite().positive() }));

async function returnStocks(tx: Prisma.TransactionClient, usage: string) {
  for (const { id, grams } of usageSchema.parse(JSON.parse(usage))) {
    await tx.pantryStock.updateMany({ where: { id }, data: { quantityG: { increment: grams } } });
  }
}

async function consume(tx: Prisma.TransactionClient, entry: FullEntry, optional = false) {
  if (entry.date > localToday()) throw new HttpError(400, "Nie można odjąć zapasów na przyszły dzień");
  const usage = [];
  for (const line of buildIngredientLines(entry)) {
    const stock = await tx.pantryStock.findUnique({ where: { productId: line.productId } });
    if (!stock?.quantityG || (stock.expiresOn && stock.expiresOn < entry.date.toISOString().slice(0, 10))) continue;
    const grams = Math.min(stock.quantityG, line.grams);
    await tx.pantryStock.update({ where: { id: stock.id }, data: { quantityG: { decrement: grams } } });
    usage.push({ id: stock.id, grams });
  }
  if (!usage.length && !optional) throw new HttpError(409, "Brak dostępnych składników w spiżarni");
  return tx.diaryEntry.update({
    where: { id: entry.id },
    data: { pantryUsage: usage.length ? JSON.stringify(usage) : null },
    include: diaryInclude,
  });
}

router.put(
  "/:id/stock",
  asyncHandler(async (req, res) => {
    const id = z.coerce.number().int().positive().parse(req.params.id);
    const { use } = z.object({ use: z.boolean() }).parse(req.body);
    const result = await prisma.$transaction(async (tx) => {
      const entry = await tx.diaryEntry.findUniqueOrThrow({ where: { id }, include: diaryInclude });
      if (use === Boolean(entry.pantryUsage)) return entry;
      if (use) return consume(tx, entry);
      await returnStocks(tx, entry.pantryUsage!);
      return tx.diaryEntry.update({ where: { id }, data: { pantryUsage: null }, include: diaryInclude });
    });
    res.json(serializeEntry(result));
  }),
);

router.get(
  "/preferences",
  asyncHandler(async (_req, res) => {
    const votes = await prisma.aiMealSuggestionFeedback.findMany({
      orderBy: { createdAt: "asc" },
      select: { rating: true, suggestionJson: true },
    });
    const ratings = new Map<string, string>();
    for (const vote of votes) {
      try {
        const name = JSON.parse(vote.suggestionJson)?.name;
        if (typeof name === "string") ratings.set(name.trim().toLowerCase(), vote.rating);
      } catch {
        continue;
      }
    }
    res.json(Object.fromEntries(ratings));
  }),
);

router.get(
  "/recent",
  asyncHandler(async (_req, res) => {
    const entries = await prisma.diaryEntry.findMany({
      where: { date: { lte: localToday() } },
      include: diaryInclude,
      take: 100,
      orderBy: [{ date: "desc" }, { id: "desc" }],
    });
    const distinct = new Map<string, FullEntry>();
    for (const e of entries) {
      const key = e.mealId
        ? "m" + e.mealId
        : e.items
            .map((i) => i.productId)
            .sort()
            .join(",");
      if (!distinct.has(key)) distinct.set(key, e);
    }
    res.json([...distinct.values()].map((e) => serializeEntry(e)));
  }),
);

router.post(
  "/undo-add",
  asyncHandler(async (req, res) => {
    const ids = z.array(z.number().int().positive()).min(1).max(500).parse(req.body);
    await prisma.$transaction(async (tx) => {
      const entries = await tx.diaryEntry.findMany({
        where: { id: { in: ids }, createdAt: { gte: new Date(Date.now() - 120000) } },
      });
      if (entries.length !== ids.length) throw new HttpError(409, "Nie można już cofnąć tej operacji.");
      for (const entry of entries) if (entry.pantryUsage) await returnStocks(tx, entry.pantryUsage);
      await tx.diaryEntry.deleteMany({ where: { id: { in: ids } } });
    });
    res.status(204).end();
  }),
);

router.post(
  "/plan",
  asyncHandler(async (req, res) => {
    const rows = z
      .array(
        z.object({
          date: z.string().date(),
          mealLabel: z.string().min(1).max(40),
          mealId: z.number().int().positive(),
          portions: z.number().positive().max(20),
        }),
      )
      .min(1)
      .max(42)
      .parse(req.body);
    const ids = await prisma.$transaction(async (tx) => {
      const added = [];
      for (const row of rows) {
        const date = normalizeDate(row.date);
        if (await tx.diaryEntry.findFirst({ where: { date, mealLabel: row.mealLabel } })) {
          throw new HttpError(409, "Jedna z sekcji jest już zajęta. Odśwież plan.");
        }
        const entry = await tx.diaryEntry.create({ data: { ...row, date } });
        added.push(entry.id);
      }
      return added;
    });
    res.status(201).json({ ids });
  }),
);

router.get(
  "/week",
  asyncHandler(async (req, res) => {
    const startStr = req.query.start as string | undefined;
    if (!startStr) throw new HttpError(400, "start query param required (YYYY-MM-DD)");
    const start = normalizeDate(startStr);
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 7);
    const entries = await prisma.diaryEntry.findMany({
      where: { date: { gte: start, lt: end } },
      include: diaryInclude,
      orderBy: { createdAt: "asc" },
    });
    const days = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(start);
      date.setUTCDate(date.getUTCDate() + index);
      const iso = date.toISOString().slice(0, 10);
      return serializeDay(
        iso,
        entries.filter((entry) => entry.date.toISOString().slice(0, 10) === iso),
      );
    });
    res.json({ start: startStr, end: days[6].date, days });
  }),
);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const dateStr = req.query.date as string | undefined;
    if (!dateStr) throw new HttpError(400, "date query param required (YYYY-MM-DD)");
    const date = normalizeDate(dateStr);
    const endOfDay = new Date(date);
    endOfDay.setUTCHours(23, 59, 59, 999);
    const entries = await prisma.diaryEntry.findMany({
      where: { date: { gte: date, lte: endOfDay } },
      include: diaryInclude,
      orderBy: { createdAt: "asc" },
    });

    res.json(serializeDay(date.toISOString().slice(0, 10), entries));
  }),
);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const data = diaryEntrySchema.parse(req.body);
    const date = normalizeDate(data.date);
    const entry = await prisma.$transaction(async (tx) => {
      const created = await tx.diaryEntry.create({
        data: {
          date,
          mealLabel: data.mealLabel ?? null,
          mealId: data.mealId ?? null,
          portions: data.portions ?? 1,
          ...(data.items && data.items.length > 0
            ? {
                items: {
                  create: data.items.map((it) => ({
                    productId: it.productId,
                    grams: it.grams,
                  })),
                },
              }
            : {}),
        },
        include: diaryInclude,
      });
      return req.body.useStock === true ? consume(tx, created, true) : created;
    });
    res.status(201).json(serializeEntry(entry));
  }),
);

router.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const data = diaryEntryPatchSchema.parse(req.body);

    const entry = await prisma.$transaction(async (tx) => {
      const updated = await tx.diaryEntry.update({
        where: { id },
        data: {
          ...(data.date !== undefined ? { date: normalizeDate(data.date) } : {}),
          ...(data.mealLabel !== undefined ? { mealLabel: data.mealLabel } : {}),
          ...(data.items !== undefined
            ? {
                mealId: null,
                portions: 1,
                items: {
                  deleteMany: {},
                  create: data.items.map((it) => ({
                    productId: it.productId,
                    grams: it.grams,
                  })),
                },
              }
            : {
                ...(data.mealId !== undefined
                  ? {
                      mealId: data.mealId,
                      ...(data.mealId !== null ? { items: { deleteMany: {} } } : {}),
                    }
                  : {}),
                ...(data.portions !== undefined ? { portions: data.portions } : {}),
              }),
        },
        include: diaryInclude,
      });
      if (
        !updated.pantryUsage ||
        (!data.items && data.portions === undefined && data.mealId === undefined && updated.date <= localToday())
      )
        return updated;
      await returnStocks(tx, updated.pantryUsage);
      if (updated.date <= localToday()) return consume(tx, updated, true);
      return tx.diaryEntry.update({ where: { id }, data: { pantryUsage: null }, include: diaryInclude });
    });
    res.json(serializeEntry(entry));
  }),
);

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const removed = await prisma.$transaction(async (tx) => {
      const entry = await tx.diaryEntry.delete({ where: { id }, include: diaryInclude });
      if (entry.pantryUsage) await returnStocks(tx, entry.pantryUsage);
      return entry;
    });
    res.json(serializeEntry(removed));
  }),
);

router.post(
  "/copy",
  asyncHandler(async (req, res) => {
    const data = diaryCopySchema.parse(req.body);
    const fromDate = normalizeDate(data.fromDate);
    const toDate = normalizeDate(data.toDate);
    const endOfFrom = new Date(fromDate);
    endOfFrom.setUTCHours(23, 59, 59, 999);

    const useEntryIds = data.entryIds && data.entryIds.length > 0;
    const sourceEntries = await prisma.diaryEntry.findMany({
      where: useEntryIds
        ? { id: { in: data.entryIds! } }
        : {
            date: { gte: fromDate, lte: endOfFrom },
            ...(data.mealLabels && data.mealLabels.length > 0 ? { mealLabel: { in: data.mealLabels } } : {}),
          },
      include: { items: true },
    });

    const created = await prisma.$transaction(
      sourceEntries.map((e) =>
        prisma.diaryEntry.create({
          data: {
            date: toDate,
            mealLabel: data.targetMealLabel ?? e.mealLabel,
            mealId: e.mealId,
            portions: e.portions,
            items: {
              create: e.items.map((it) => ({
                productId: it.productId,
                grams: it.grams,
              })),
            },
          },
          include: diaryInclude,
        }),
      ),
    );

    res.status(201).json({
      copied: created.length,
      entries: created.map((entry) => serializeEntry(entry)),
    });
  }),
);

export default router;
