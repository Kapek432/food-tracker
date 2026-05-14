import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { asyncHandler, HttpError } from "../middleware/error.js";
import {
  bestPricePerGram,
  dateRangeUTC,
  dateToISO,
  macrosForItem,
  normalizeDate,
} from "../lib/calc.js";

const router = Router();

function csvEscape(v: unknown): string {
  if (v === null || v === undefined) return "";
  const s = String(v);
  if (/[",\n;]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function rowsToCsv(headers: string[], rows: (string | number | null)[][]): string {
  const out: string[] = [headers.join(",")];
  for (const row of rows) {
    out.push(row.map(csvEscape).join(","));
  }
  return "\ufeff" + out.join("\r\n");
}

function fmt(n: number, decimals = 2): string {
  return n.toFixed(decimals);
}

router.get(
  "/diary.csv",
  asyncHandler(async (req, res) => {
    const from = req.query.from as string | undefined;
    const to = req.query.to as string | undefined;
    if (!from || !to) throw new HttpError(400, "from i to są wymagane (YYYY-MM-DD)");
    const range = dateRangeUTC(from, to);

    const entries = await prisma.diaryEntry.findMany({
      where: { date: range },
      orderBy: [{ date: "asc" }, { id: "asc" }],
      include: {
        meal: {
          include: {
            items: {
              include: { product: { include: { prices: { include: { store: true } } } } },
            },
          },
        },
        items: {
          include: { product: { include: { prices: { include: { store: true } } } } },
        },
      },
    });

    const headers = [
      "date",
      "mealLabel",
      "source",
      "mealName",
      "productName",
      "grams",
      "calories",
      "protein_g",
      "fat_g",
      "carbs_g",
      "cost_zl",
      "bestStore",
    ];
    const rows: (string | number | null)[][] = [];

    for (const entry of entries) {
      const dateISO = dateToISO(normalizeDate(entry.date));
      if (entry.meal) {
        const portions = entry.meal.prepPortions || 1;
        const factor = (entry.portions || 1) / portions;
        for (const it of entry.meal.items) {
          const grams = it.grams * factor;
          const m = macrosForItem(grams, {
            caloriesPer100g: it.product.caloriesPer100g,
            proteinPer100g: it.product.proteinPer100g,
            fatPer100g: it.product.fatPer100g,
            carbsPer100g: it.product.carbsPer100g,
          });
          const pg = bestPricePerGram(it.product.prices ?? []);
          const cost = pg !== null ? pg * grams : null;
          const bestStoreEntry = (it.product.prices ?? [])
            .slice()
            .sort((a, b) => a.price / a.weightG - b.price / b.weightG)[0];
          rows.push([
            dateISO,
            entry.mealLabel ?? "",
            "meal",
            entry.meal.name,
            it.product.name,
            fmt(grams, 1),
            fmt(m.calories, 1),
            fmt(m.protein, 1),
            fmt(m.fat, 1),
            fmt(m.carbs, 1),
            cost !== null ? fmt(cost, 2) : "",
            bestStoreEntry?.store?.name ?? "",
          ]);
        }
      }
      for (const it of entry.items) {
        const grams = it.grams;
        const m = macrosForItem(grams, {
          caloriesPer100g: it.product.caloriesPer100g,
          proteinPer100g: it.product.proteinPer100g,
          fatPer100g: it.product.fatPer100g,
          carbsPer100g: it.product.carbsPer100g,
        });
        const pg = bestPricePerGram(it.product.prices ?? []);
        const cost = pg !== null ? pg * grams : null;
        const bestStoreEntry = (it.product.prices ?? [])
          .slice()
          .sort((a, b) => a.price / a.weightG - b.price / b.weightG)[0];
        rows.push([
          dateISO,
          entry.mealLabel ?? "",
          "adhoc",
          "",
          it.product.name,
          fmt(grams, 1),
          fmt(m.calories, 1),
          fmt(m.protein, 1),
          fmt(m.fat, 1),
          fmt(m.carbs, 1),
          cost !== null ? fmt(cost, 2) : "",
          bestStoreEntry?.store?.name ?? "",
        ]);
      }
    }

    res
      .setHeader("Content-Type", "text/csv; charset=utf-8")
      .setHeader(
        "Content-Disposition",
        `attachment; filename="diary-${from}-${to}.csv"`,
      )
      .send(rowsToCsv(headers, rows));
  }),
);

router.get(
  "/meals.csv",
  asyncHandler(async (_req, res) => {
    const meals = await prisma.meal.findMany({
      orderBy: [{ name: "asc" }],
      include: {
        items: {
          include: { product: { include: { prices: true } } },
        },
      },
    });

    const headers = [
      "mealName",
      "prepPortions",
      "isFavorite",
      "productName",
      "grams",
      "caloriesPerItem",
      "protein_g",
      "fat_g",
      "carbs_g",
      "costPerItem_zl",
    ];
    const rows: (string | number | null)[][] = [];

    for (const meal of meals) {
      for (const it of meal.items) {
        const grams = it.grams;
        const m = macrosForItem(grams, {
          caloriesPer100g: it.product.caloriesPer100g,
          proteinPer100g: it.product.proteinPer100g,
          fatPer100g: it.product.fatPer100g,
          carbsPer100g: it.product.carbsPer100g,
        });
        const pg = bestPricePerGram(it.product.prices ?? []);
        const cost = pg !== null ? pg * grams : null;
        rows.push([
          meal.name,
          meal.prepPortions ?? 1,
          meal.isFavorite ? "true" : "false",
          it.product.name,
          fmt(grams, 1),
          fmt(m.calories, 1),
          fmt(m.protein, 1),
          fmt(m.fat, 1),
          fmt(m.carbs, 1),
          cost !== null ? fmt(cost, 2) : "",
        ]);
      }
    }

    res
      .setHeader("Content-Type", "text/csv; charset=utf-8")
      .setHeader("Content-Disposition", `attachment; filename="meals.csv"`)
      .send(rowsToCsv(headers, rows));
  }),
);

export default router;
