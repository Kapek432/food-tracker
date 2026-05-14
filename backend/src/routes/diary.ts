import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { asyncHandler, HttpError } from "../middleware/error.js";
import { diaryCopySchema, diaryEntrySchema, diaryEntryPatchSchema } from "../schemas/index.js";
import {
  bestPricePerGram,
  macrosForItem,
  normalizeDate,
  roundMacros,
  scaleMacros,
  sumMacros,
} from "../lib/calc.js";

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
    macros: roundMacros(sumMacros(macroList)),
    cost: costKnown ? Math.round(cost * 100) / 100 : null,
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

function serializeEntry(entry: any) {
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
          prepPortions: entry.meal.prepPortions,
        }
      : null,
    ingredientLines,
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
    totals: computeEntryTotals(entry),
  };
}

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

    const serialized = entries.map(serializeEntry);

    const dayMacros = sumMacros(
      serialized.map((e) => ({
        calories: e.totals.macros.calories,
        protein: e.totals.macros.protein,
        fat: e.totals.macros.fat,
        carbs: e.totals.macros.carbs,
      })),
    );
    const dayCost = serialized.reduce(
      (acc: number | null, e) => {
        if (acc === null || e.totals.cost === null) return null;
        return acc + e.totals.cost;
      },
      0 as number | null,
    );

    res.json({
      date: date.toISOString().slice(0, 10),
      entries: serialized,
      totals: {
        macros: roundMacros(dayMacros),
        cost: dayCost === null ? null : Math.round(dayCost * 100) / 100,
      },
    });
  }),
);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const data = diaryEntrySchema.parse(req.body);
    const date = normalizeDate(data.date);
    const entry = await prisma.diaryEntry.create({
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
    res.status(201).json(serializeEntry(entry));
  }),
);

router.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const data = diaryEntryPatchSchema.parse(req.body);

    const entry = await prisma.diaryEntry.update({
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
    res.json(serializeEntry(entry));
  }),
);

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    await prisma.diaryEntry.delete({ where: { id } });
    res.status(204).end();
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

    const sourceEntries = await prisma.diaryEntry.findMany({
      where: {
        date: { gte: fromDate, lte: endOfFrom },
        ...(data.mealLabels && data.mealLabels.length > 0
          ? { mealLabel: { in: data.mealLabels } }
          : {}),
      },
      include: { items: true },
    });

    const created = await prisma.$transaction(
      sourceEntries.map((e) =>
        prisma.diaryEntry.create({
          data: {
            date: toDate,
            mealLabel: e.mealLabel,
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
      entries: created.map(serializeEntry),
    });
  }),
);

export default router;
