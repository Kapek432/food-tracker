import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { asyncHandler } from "../middleware/error.js";
import {
  bestPricePerGram,
  dateToISO,
  endOfMonthUTC,
  endOfWeekSunday,
  normalizeDate,
  startOfMonthUTC,
  startOfWeekMonday,
} from "../lib/calc.js";

const router = Router();

async function spentBetween(from: Date, to: Date): Promise<{ spent: number; known: boolean }> {
  const range = { gte: from, lte: new Date(to) };
  range.lte.setUTCHours(23, 59, 59, 999);
  const entries = await prisma.diaryEntry.findMany({
    where: { date: range },
    include: {
      meal: {
        include: {
          items: { include: { product: { include: { prices: true } } } },
        },
      },
      items: { include: { product: { include: { prices: true } } } },
    },
  });
  let spent = 0;
  let known = true;
  for (const entry of entries) {
    if (entry.meal) {
      const portions = entry.meal.prepPortions || 1;
      const factor = (entry.portions || 1) / portions;
      let mealCost = 0;
      for (const it of entry.meal.items) {
        const pg = bestPricePerGram(it.product.prices ?? []);
        if (pg === null) known = false;
        else mealCost += pg * it.grams;
      }
      spent += mealCost * factor;
    }
    for (const it of entry.items) {
      const pg = bestPricePerGram(it.product.prices ?? []);
      if (pg === null) known = false;
      else spent += pg * it.grams;
    }
  }
  return { spent: Math.round(spent * 100) / 100, known };
}

function bucket(spent: number, known: boolean, limit: number | null) {
  return {
    spent,
    known,
    limit,
    pct: limit && limit > 0 ? Math.round((spent / limit) * 1000) / 10 : null,
    over: limit !== null && spent > limit,
    remaining: limit !== null ? Math.round((limit - spent) * 100) / 100 : null,
  };
}

router.get(
  "/status",
  asyncHandler(async (req, res) => {
    const dateStr = (req.query.date as string) || dateToISO(new Date());
    const date = normalizeDate(dateStr);

    const profile = await prisma.userProfile.findFirst();
    const limits = {
      daily: profile?.budgetDaily ?? null,
      weekly: profile?.budgetWeekly ?? null,
      monthly: profile?.budgetMonthly ?? null,
    };

    const weekStart = startOfWeekMonday(date);
    const weekEnd = endOfWeekSunday(date);
    const monthStart = startOfMonthUTC(date);
    const monthEnd = endOfMonthUTC(date);

    const [dayRes, weekRes, monthRes] = await Promise.all([
      spentBetween(date, date),
      spentBetween(weekStart, weekEnd),
      spentBetween(monthStart, monthEnd),
    ]);

    res.json({
      date: dateToISO(date),
      day: bucket(dayRes.spent, dayRes.known, limits.daily),
      week: {
        ...bucket(weekRes.spent, weekRes.known, limits.weekly),
        from: dateToISO(weekStart),
        to: dateToISO(weekEnd),
      },
      month: {
        ...bucket(monthRes.spent, monthRes.known, limits.monthly),
        from: dateToISO(monthStart),
        to: dateToISO(monthEnd),
      },
    });
  }),
);

export default router;
