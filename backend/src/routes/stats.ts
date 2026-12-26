import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { asyncHandler, HttpError } from "../middleware/error.js";
import {
  bestPricePerGram,
  dateRangeUTC,
  dateToISO,
  endOfMonthUTC,
  endOfWeekSunday,
  macrosForItem,
  normalizeDate,
  roundMacros,
  scaleMacros,
  shiftDaysUTC,
  startOfMonthUTC,
  startOfWeekMonday,
  sumMacros,
} from "../lib/calc.js";

const router = Router();

interface DayBucket {
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
  cost: number;
  costKnown: boolean;
  waterMl: number;
}

function emptyBucket(): DayBucket {
  return {
    calories: 0,
    protein: 0,
    fat: 0,
    carbs: 0,
    cost: 0,
    costKnown: true,
    waterMl: 0,
  };
}

async function aggregateDays(start: Date, end: Date): Promise<Map<string, DayBucket>> {
  const range = { gte: start, lte: new Date(end) };
  range.lte.setUTCHours(23, 59, 59, 999);

  const [entries, waterLogs] = await Promise.all([
    prisma.diaryEntry.findMany({
      where: { date: range },
      include: {
        meal: {
          include: {
            items: { include: { product: { include: { prices: true } } } },
          },
        },
        items: { include: { product: { include: { prices: true } } } },
      },
    }),
    prisma.waterLog.findMany({ where: { date: range } }),
  ]);

  const byDate = new Map<string, DayBucket>();
  for (let d = new Date(start); d <= end; d = shiftDaysUTC(d, 1)) {
    byDate.set(dateToISO(d), emptyBucket());
  }

  for (const entry of entries) {
    const key = dateToISO(normalizeDate(entry.date));
    const bucket = byDate.get(key);
    if (!bucket) continue;
    let entryCost = 0;
    let costKnown = true;

    if (entry.meal) {
      const portions = entry.meal.prepPortions || 1;
      const factor = (entry.portions || 1) / portions;
      const mealMacros = sumMacros(
        entry.meal.items.map((it) =>
          macrosForItem(it.grams, {
            caloriesPer100g: it.product.caloriesPer100g,
            proteinPer100g: it.product.proteinPer100g,
            fatPer100g: it.product.fatPer100g,
            carbsPer100g: it.product.carbsPer100g,
          }),
        ),
      );
      const scaled = scaleMacros(mealMacros, factor);
      bucket.calories += scaled.calories;
      bucket.protein += scaled.protein;
      bucket.fat += scaled.fat;
      bucket.carbs += scaled.carbs;

      let mealCost = 0;
      for (const it of entry.meal.items) {
        const pg = bestPricePerGram(it.product.prices ?? []);
        if (pg === null) costKnown = false;
        else mealCost += pg * it.grams;
      }
      entryCost += mealCost * factor;
    }

    for (const it of entry.items) {
      const m = macrosForItem(it.grams, {
        caloriesPer100g: it.product.caloriesPer100g,
        proteinPer100g: it.product.proteinPer100g,
        fatPer100g: it.product.fatPer100g,
        carbsPer100g: it.product.carbsPer100g,
      });
      bucket.calories += m.calories;
      bucket.protein += m.protein;
      bucket.fat += m.fat;
      bucket.carbs += m.carbs;
      const pg = bestPricePerGram(it.product.prices ?? []);
      if (pg === null) costKnown = false;
      else entryCost += pg * it.grams;
    }

    bucket.cost += entryCost;
    if (!costKnown) bucket.costKnown = false;
  }

  for (const log of waterLogs) {
    const key = dateToISO(normalizeDate(log.date));
    const bucket = byDate.get(key);
    if (!bucket) continue;
    bucket.waterMl += log.amountMl;
  }

  return byDate;
}

function serializeDays(map: Map<string, DayBucket>) {
  return Array.from(map.entries()).map(([date, v]) => ({
    date,
    ...roundMacros({
      calories: v.calories,
      protein: v.protein,
      fat: v.fat,
      carbs: v.carbs,
    }),
    cost: v.costKnown ? Math.round(v.cost * 100) / 100 : null,
    waterMl: Math.round(v.waterMl),
  }));
}

function totalsFromMap(map: Map<string, DayBucket>) {
  const totals = { calories: 0, protein: 0, fat: 0, carbs: 0, cost: 0, costKnown: true, waterMl: 0 };
  for (const v of map.values()) {
    totals.calories += v.calories;
    totals.protein += v.protein;
    totals.fat += v.fat;
    totals.carbs += v.carbs;
    totals.cost += v.cost;
    totals.waterMl += v.waterMl;
    if (!v.costKnown) totals.costKnown = false;
  }
  return totals;
}

function rangeFor(rangeType: "week" | "month", input: Date | string) {
  const date = normalizeDate(input);
  if (Number.isNaN(date.getTime())) throw new HttpError(400, "Invalid date");
  if (rangeType === "week") {
    return { from: startOfWeekMonday(date), to: endOfWeekSunday(date) };
  }
  return { from: startOfMonthUTC(date), to: endOfMonthUTC(date) };
}

function todayDate(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

function throughToday(range: { from: Date; to: Date }, today: Date) {
  return { from: range.from, to: range.to > today ? today : range.to };
}

function summarizePeriod(
  totals: ReturnType<typeof totalsFromMap>,
  dayCount: number,
  { from, to }: { from: Date; to: Date },
) {
  const divisor = dayCount || 1;
  return {
    from: dateToISO(from),
    to: dateToISO(to),
    totals: {
      ...roundMacros(totals),
      cost: totals.costKnown ? Math.round(totals.cost * 100) / 100 : null,
      waterMl: Math.round(totals.waterMl),
    },
    averages: {
      ...roundMacros({
        calories: totals.calories / divisor,
        protein: totals.protein / divisor,
        fat: totals.fat / divisor,
        carbs: totals.carbs / divisor,
      }),
      cost: totals.costKnown ? Math.round((totals.cost / divisor) * 100) / 100 : null,
      waterMl: Math.round(totals.waterMl / divisor),
    },
  };
}

router.get("/insights",asyncHandler(async (_req,res)=>{
  const today=todayDate();
  const from=shiftDaysUTC(startOfWeekMonday(today),-13*7);
  const range={gte:from,lt:shiftDaysUTC(today,1)};
  const [values,activities,measurements,entries,recipes,allDays,allMeals]=await Promise.all([
    aggregateDays(from,today),
    prisma.activityLog.findMany({where:{date:range},select:{date:true,durationSeconds:true}}),
    prisma.bodyMeasurement.findMany({where:{date:range},select:{date:true,weightKg:true}}),
    prisma.diaryEntry.findMany({where:{date:range},include:{
      meal:{include:{items:{include:{product:{select:{caloriesPer100g:true}}}}}},
      items:{include:{product:{select:{caloriesPer100g:true}}}},
    }}),
    prisma.meal.count(),
    prisma.diaryEntry.findMany({where:{date:{lt:range.lt}},distinct:["date"],select:{date:true}}),
    prisma.diaryEntry.findMany({where:{date:{lt:range.lt},mealId:{not:null}},distinct:["mealId"],select:{mealId:true}}),
  ]);
  const slots=new Map<string,Record<string,number>>();
  const products=new Map<string,Set<number>>();
  const meals=new Map<string,string[]>();
  for(const entry of entries){
    const date=dateToISO(entry.date);
    const day=slots.get(date)??Object.create(null);
    const ids=products.get(date)??new Set<number>();
    const names=meals.get(date)??[];
    const label=entry.mealLabel||"Pozostałe";
    let kcal=0;
    for(const it of entry.items){ids.add(it.productId);kcal+=it.grams*it.product.caloriesPer100g/100}
    if(entry.meal){
      names.push(entry.meal.name);
      for(const it of entry.meal.items){
        ids.add(it.productId);
        kcal+=it.grams*it.product.caloriesPer100g/100*entry.portions/entry.meal.prepPortions;
      }
    }
    day[label]=(day[label]??0)+kcal;
    slots.set(date,day); products.set(date,ids); meals.set(date,names);
  }
  res.json({recipes,activeDays:allDays.length,uniqueMeals:allMeals.length,days:serializeDays(values).map(d=>({
    ...d,slots:slots.get(d.date)??{},products:[...products.get(d.date)??[]],meals:meals.get(d.date)??[],
    weight:measurements.find(m=>dateToISO(m.date)===d.date)?.weightKg??null,
    minutes:activities.filter(a=>dateToISO(a.date)===d.date).reduce((s,a)=>s+a.durationSeconds/60,0)
  }))});
}));

router.get(
  "/activity",
  asyncHandler(async (req, res) => {
    const today = todayDate();
    const from = shiftDaysUTC(startOfWeekMonday(today), -13 * 7);
    const entries = await prisma.diaryEntry.findMany({
      where: { date: { gte: from, lt: shiftDaysUTC(today, 1) } },
      select: { date: true, mealLabel: true },
    });
    const slots = new Map<string, Set<string>>();
    for (const entry of entries) {
      const date = dateToISO(entry.date);
      const labels = slots.get(date) ?? new Set<string>();
      labels.add(entry.mealLabel || "Pozostałe");
      slots.set(date, labels);
    }
    res.json({
      from: dateToISO(from),
      to: dateToISO(today),
      counts: Object.fromEntries([...slots].map(([date, labels]) => [date, labels.size])),
    });
  }),
);

router.get(
  "/macros",
  asyncHandler(async (req, res) => {
    const from = req.query.from as string | undefined;
    const to = req.query.to as string | undefined;
    if (!from || !to)
      throw new HttpError(400, "from and to query params required (YYYY-MM-DD)");
    const r = dateRangeUTC(from, to);
    const map = await aggregateDays(r.gte, r.lte);
    res.json({ from, to, days: serializeDays(map) });
  }),
);

router.get(
  "/summary",
  asyncHandler(async (req, res) => {
    const rangeType = req.query.range || "week";
    const today = todayDate();
    let period;
    if (rangeType === "custom") {
      const { from, to } = req.query;
      if (typeof from !== "string" || typeof to !== "string") {
        throw new HttpError(400, "from and to query params required (YYYY-MM-DD)");
      }
      period = { from: normalizeDate(from), to: normalizeDate(to) };
      if (!(period.from <= period.to)) throw new HttpError(400, "Invalid date range");
    } else {
      if (rangeType !== "week" && rangeType !== "month") {
        throw new HttpError(400, "range must be week, month or custom");
      }
      period = rangeFor(rangeType, (req.query.date as string) || dateToISO(today));
    }
    const r = throughToday(period, today);
    const map = await aggregateDays(r.from, r.to);
    res.json({
      range: rangeType,
      ...summarizePeriod(totalsFromMap(map), map.size, r),
      days: serializeDays(map),
    });
  }),
);

router.get(
  "/compare",
  asyncHandler(async (req, res) => {
    const rangeType = (req.query.range as "week" | "month") || "week";
    const today = todayDate();
    const date = (req.query.date as string) || dateToISO(today);
    if (rangeType !== "week" && rangeType !== "month") {
      throw new HttpError(400, "range must be week or month");
    }
    const curr = throughToday(rangeFor(rangeType, date), today);
    const prevDate = shiftDaysUTC(curr.from, -1);
    const prev = throughToday(rangeFor(rangeType, prevDate), today);

    const [currMap, prevMap] = await Promise.all([
      aggregateDays(curr.from, curr.to),
      aggregateDays(prev.from, prev.to),
    ]);

    const currTotals = totalsFromMap(currMap);
    const prevTotals = totalsFromMap(prevMap);
    const pctDelta = (key: "calories" | "protein" | "fat" | "carbs" | "cost" | "waterMl") => {
      if (!currMap.size || !prevMap.size) return null;
      const a = currTotals[key] / currMap.size;
      const b = prevTotals[key] / prevMap.size;
      if (b === 0) return a === 0 ? 0 : null;
      return Math.round(((a - b) / b) * 100 * 10) / 10;
    };

    res.json({
      range: rangeType,
      current: summarizePeriod(currTotals, currMap.size, curr),
      previous: summarizePeriod(prevTotals, prevMap.size, prev),
      delta: {
        caloriesPct: pctDelta("calories"),
        proteinPct: pctDelta("protein"),
        fatPct: pctDelta("fat"),
        carbsPct: pctDelta("carbs"),
        costPct:
          currTotals.costKnown && prevTotals.costKnown
            ? pctDelta("cost")
            : null,
        waterMlPct: pctDelta("waterMl"),
      },
    });
  }),
);

router.get(
  "/top",
  asyncHandler(async (req, res) => {
    const rangeType = (req.query.range as "week" | "month") || "week";
    const today = todayDate();
    const date = (req.query.date as string) || dateToISO(today);
    const kind = (req.query.kind as "product" | "meal") || "product";
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    if (rangeType !== "week" && rangeType !== "month") {
      throw new HttpError(400, "range must be week or month");
    }
    if (kind !== "product" && kind !== "meal") {
      throw new HttpError(400, "kind must be product or meal");
    }
    const r = throughToday(rangeFor(rangeType, date), today);
    const range = { gte: r.from, lte: new Date(r.to) };
    range.lte.setUTCHours(23, 59, 59, 999);

    if (kind === "meal") {
      const entries = await prisma.diaryEntry.findMany({
        where: { date: range, mealId: { not: null } },
        include: { meal: true },
      });
      const counts = new Map<number, { meal: { id: number; name: string }; count: number; totalPortions: number }>();
      for (const e of entries) {
        if (!e.meal) continue;
        const cur = counts.get(e.meal.id);
        if (cur) {
          cur.count += 1;
          cur.totalPortions += e.portions || 1;
        } else {
          counts.set(e.meal.id, {
            meal: { id: e.meal.id, name: e.meal.name },
            count: 1,
            totalPortions: e.portions || 1,
          });
        }
      }
      const list = Array.from(counts.values())
        .sort((a, b) => b.count - a.count || b.totalPortions - a.totalPortions)
        .slice(0, limit);
      res.json({ range: rangeType, from: dateToISO(r.from), to: dateToISO(r.to), kind, items: list });
      return;
    }

    // product aggregation
    const entries = await prisma.diaryEntry.findMany({
      where: { date: range },
      include: {
        meal: { include: { items: { include: { product: true } } } },
        items: { include: { product: true } },
      },
    });

    const aggregated = new Map<
      number,
      { product: { id: number; name: string }; totalGrams: number; occurrences: number }
    >();

    for (const entry of entries) {
      if (entry.meal) {
        const portions = entry.meal.prepPortions || 1;
        const factor = (entry.portions || 1) / portions;
        for (const it of entry.meal.items) {
          const grams = it.grams * factor;
          const cur = aggregated.get(it.product.id);
          if (cur) {
            cur.totalGrams += grams;
            cur.occurrences += 1;
          } else {
            aggregated.set(it.product.id, {
              product: { id: it.product.id, name: it.product.name },
              totalGrams: grams,
              occurrences: 1,
            });
          }
        }
      }
      for (const it of entry.items) {
        const cur = aggregated.get(it.product.id);
        if (cur) {
          cur.totalGrams += it.grams;
          cur.occurrences += 1;
        } else {
          aggregated.set(it.product.id, {
            product: { id: it.product.id, name: it.product.name },
            totalGrams: it.grams,
            occurrences: 1,
          });
        }
      }
    }

    const list = Array.from(aggregated.values())
      .map((v) => ({
        product: v.product,
        totalGrams: Math.round(v.totalGrams * 10) / 10,
        occurrences: v.occurrences,
      }))
      .sort((a, b) => b.totalGrams - a.totalGrams)
      .slice(0, limit);

    res.json({ range: rangeType, from: dateToISO(r.from), to: dateToISO(r.to), kind, items: list });
  }),
);

router.get(
  "/rankings",
  asyncHandler(async (req, res) => {
    const metric = (req.query.metric as "proteinCost" | "calorieCost") || "proteinCost";
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    if (metric !== "proteinCost" && metric !== "calorieCost") {
      throw new HttpError(400, "metric must be proteinCost or calorieCost");
    }

    const products = await prisma.product.findMany({
      include: { prices: true },
    });

    const ranked = products
      .map((p) => {
        const pg = bestPricePerGram(p.prices ?? []);
        if (pg === null) return null;
        if (metric === "proteinCost") {
          if (!p.proteinPer100g || p.proteinPer100g <= 0) return null;
          const cost = (pg * 100) / p.proteinPer100g; // zł / g białka per 100g produktu... no wait, this is zł/(g białka)
          // re-compute correctly: zł / (gram białka)
          // pg = zł/g produktu; w 100 g produktu jest proteinPer100g g białka
          // koszt 1 g białka = pg * 100 / proteinPer100g (bo 100g produktu kosztuje pg*100, daje proteinPer100g g białka)
          // koszt 100g białka = (pg * 100 / proteinPer100g) * 100
          const costPer100gProtein = (pg * 100 * 100) / p.proteinPer100g;
          return {
            product: { id: p.id, name: p.name },
            metricValue: Math.round(costPer100gProtein * 100) / 100,
            unit: "zł / 100g białka",
            proteinPer100g: p.proteinPer100g,
            pricePerGram: pg,
          };
        }
        // calorieCost: zł za 1000 kcal
        if (!p.caloriesPer100g || p.caloriesPer100g <= 0) return null;
        const costPer1000kcal = (pg * 100 * 1000) / p.caloriesPer100g;
        return {
          product: { id: p.id, name: p.name },
          metricValue: Math.round(costPer1000kcal * 100) / 100,
          unit: "zł / 1000 kcal",
          caloriesPer100g: p.caloriesPer100g,
          pricePerGram: pg,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => a.metricValue - b.metricValue)
      .slice(0, limit);

    res.json({ metric, items: ranked });
  }),
);

router.get(
  "/nutrients",
  asyncHandler(async (req, res) => {
    const from = req.query.from as string | undefined;
    const to = req.query.to as string | undefined;
    if (!from || !to) throw new HttpError(400, "from and to query params required");
    const entries = await prisma.diaryEntry.findMany({
      where: { date: dateRangeUTC(from, to) },
      include: {
        meal: { include: { items: { include: { product: true } } } },
        items: { include: { product: true } },
      },
    });
    const totals = {
      fiber: { value: 0, complete: true },
      sugars: { value: 0, complete: true },
      saturatedFat: { value: 0, complete: true },
      salt: { value: 0, complete: true },
    };
    const add = (product: any, grams: number) => {
      const fields = [
        ["fiber", product.fiberPer100g],
        ["sugars", product.sugarsPer100g],
        ["saturatedFat", product.saturatedFatPer100g],
        ["salt", product.saltPer100g],
      ] as const;
      for (const [key, value] of fields) {
        if (value == null) totals[key].complete = false;
        else totals[key].value += (value * grams) / 100;
      }
    };
    for (const entry of entries) {
      if (entry.meal) {
        const factor = (entry.portions || 1) / (entry.meal.prepPortions || 1);
        for (const item of entry.meal.items) add(item.product, item.grams * factor);
      }
      for (const item of entry.items) add(item.product, item.grams);
    }
    for (const value of Object.values(totals)) value.value = Math.round(value.value * 10) / 10;
    res.json({ from, to, totals });
  }),
);

export default router;
