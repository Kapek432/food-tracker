import type { DiaryDay, DiaryEntry, Meal, PantryStock, Profile, Macros } from "./api";
import { normalizeFood } from "./dishes";
import { MEAL_SLOT_IDS, mergeIngredientLines } from "./mealSlots";
import { shiftDay } from "./utils";

export type Options = {
  preferred: string;
  excluded: string;
  minutes: string;
  favoritesOnly: boolean;
  available: boolean;
  fresh: boolean;
  cheap: boolean;
  batch: boolean;
};
export type Sources = {
  meals: Meal[];
  history: DiaryEntry[];
  stocks: PantryStock[];
  profile: Profile;
  feedback: Record<string, string>;
};
export type PickMeal = {
  date: string;
  mealLabel: string;
  meal: Meal;
  portions: number;
  cost: number | null;
  macros: Macros;
  missing: number;
  urgent: boolean;
  score: number;
};
const keys = ["calories", "protein", "fat", "carbs"] as const;
const goals = ["calorieGoal", "proteinGoal", "fatGoal", "carbsGoal"] as const;
const split = (s: string) => s.split(",").map(normalizeFood).filter(Boolean);
const ingredients = (meal: Meal, portions: number) =>
  mergeIngredientLines(
    meal.items.map((it) => ({ productId: it.productId, grams: (it.grams * portions) / meal.prepPortions })),
  );
export function limits(p: Profile) {
  return Math.min(p.budgetDaily ?? Infinity, (p.budgetWeekly ?? Infinity) / 7, (p.budgetMonthly ?? Infinity) / 30);
}
export function sections(count: number) {
  const priority = [0, 5, 2, 1, 3, 4];
  return MEAL_SLOT_IDS.filter((_, i) => priority.indexOf(i) < count);
}
function catalog(src: Sources, opt: Options) {
  const excluded = split(opt.excluded),
    preferred = split(opt.preferred);
  return src.meals.flatMap((meal) => {
    const names = normalizeFood([meal.name, ...meal.items.map((i) => i.product.name)].join(" "));
    if (
      (opt.favoritesOnly && !meal.isFavorite) ||
      excluded.some((s) => names.includes(s)) ||
      (+opt.minutes > 0 && (!meal.prepTimeMin || meal.prepTimeMin > +opt.minutes)) ||
      !meal.items.length ||
      !meal.perPortion.macros.calories
    )
      return [];
    const votes = src.feedback[meal.name.trim().toLowerCase()];
    const affinity =
      (meal.isFavorite ? 0.38 : 0) +
      ((meal.rating ?? 3) - 3) * 0.18 +
      (meal.toCook ? 0.1 : 0) +
      (preferred.some((s) => names.includes(s)) ? 0.6 : 0) +
      (meal.items.some((i) => i.product.isFavorite) ? 0.1 : 0) +
      (votes === "up" ? 0.4 : votes === "down" ? -0.8 : 0);
    return [{ meal, affinity, history: src.history.filter((e) => e.mealId === meal.id) }];
  });
}
function rank(
  candidates: ReturnType<typeof catalog>,
  p: Profile,
  opt: Options,
  day: DiaryDay,
  label: string,
  slots: number,
  used: PickMeal[],
  stock: Map<number, PantryStock>,
  budget: number,
) {
  const prior = used.filter((e) => e.date === day.date);
  const target = keys.map((key, i) =>
    p[goals[i]]
      ? Math.max(0, p[goals[i]]! - day.totals.macros[key] - prior.reduce((a, e) => a + e.macros[key], 0)) / slots
      : null,
  );
  const picks: PickMeal[] = [];
  for (const { meal, affinity, history } of candidates) {
    const same = history.some((e) => e.mealLabel === label);
    const repeated = used.filter((e) => e.meal.id === meal.id);
    const recent = history.some(
      (e) => e.date.slice(0, 10) >= shiftDay(day.date, -7) && e.date.slice(0, 10) <= day.date,
    );
    if (opt.fresh && (recent || repeated.length || day.entries.some((e) => e.mealId === meal.id))) continue;
    const family = normalizeFood(meal.name).split(" ")[0];
    const similar = prior.some((e) => normalizeFood(e.meal.name).split(" ")[0] === family);
    const penalty =
      (similar ? 1.8 : 0) +
      repeated.length * 0.6 +
      (repeated.some((e) => e.date === day.date) || day.entries.some((e) => e.mealId === meal.id) ? 3 : 0) +
      (label === "Śniadanie" && repeated.some((e) => e.mealLabel === label && e.date >= shiftDay(day.date, -2))
        ? 3
        : 0);
    let best: PickMeal | undefined;
    for (const portions of [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]) {
      const cost = meal.perPortion.cost === null ? null : meal.perPortion.cost * portions;
      if ((cost === null && (Number.isFinite(budget) || opt.cheap)) || (cost !== null && cost > budget + 0.001))
        continue;
      const lines = ingredients(meal, portions);
      let missing = 0,
        urgent = false;
      for (const line of lines) {
        const s = stock.get(line.productId);
        if (!s || (s.expiresOn && s.expiresOn < day.date) || s.quantityG < line.grams) missing++;
        else if (s.expiresOn && s.expiresOn <= shiftDay(day.date, 3)) urgent = true;
      }
      if (opt.available && missing) continue;
      const macros = { ...meal.perPortion.macros };
      let score =
        penalty -
        affinity -
        (same ? 0.95 : 0) +
        Math.abs(1 - portions) * 0.32 +
        (missing / Math.max(1, lines.length)) * 0.35 -
        (urgent ? 0.5 : 0);
      for (const [i, k] of keys.entries()) {
        macros[k] *= portions;
        const t = target[i];
        if (t !== null)
          score += ([3, 1.6, 0.65, 0.65][i] * Math.abs(macros[k] - t)) / Math.max(t, [150, 15, 10, 20][i]);
      }
      if (cost !== null && Number.isFinite(budget)) score += Math.max(0, cost - budget / slots) * 0.55;
      if (!best || score < best.score)
        best = { date: day.date, mealLabel: label, meal, portions, cost, macros, score, missing, urgent };
    }
    if (best) picks.push(best);
  }
  return picks.sort((a, b) =>
    opt.cheap ? (a.cost ?? Infinity) - (b.cost ?? Infinity) || a.score - b.score : a.score - b.score,
  );
}
export function propose(
  src: Sources,
  opt: Options,
  days: DiaryDay[],
  single: string | null,
  locked: PickMeal[] = [],
  variation = 0,
  weekLeft = Infinity,
  monthLeft: Readonly<Record<string, number>> = {},
) {
  const p = src.profile,
    choices = catalog(src, opt),
    used: PickMeal[] = [...locked];
  const monthly = { ...monthLeft };
  const stocks = new Map(src.stocks.map((s) => [s.productId, { ...s }]));
  function reserve(productId: number, grams: number) {
    const s = stocks.get(productId);
    if (s) s.quantityG = Math.max(0, s.quantityG - grams);
  }
  if (!single)
    for (const day of days)
      for (const e of day.entries) if (!e.stockUsed) for (const i of e.ingredientLines) reserve(i.productId, i.grams);
  function reserveMeal(e: PickMeal) {
    for (const i of ingredients(e.meal, e.portions)) reserve(i.productId, i.grams);
    weekLeft -= e.cost ?? 0;
    const month = e.date.slice(0, 7);
    monthly[month] = (monthly[month] ?? Infinity) - (e.cost ?? 0);
  }
  locked.forEach(reserveMeal);
  const count = Math.max(1, Math.min(p.mealsPerDay ?? 4, 6));
  for (const [i, day] of days.entries()) {
    const existing = new Set(day.entries.map((e) => e.mealLabel));
    const taken = locked.filter((e) => e.date === day.date);
    const labels = single
      ? [single]
      : sections(count)
          .filter((l) => !existing.has(l) && !taken.some((e) => e.mealLabel === l))
          .slice(0, Math.max(0, count - existing.size - taken.length));
    let remaining =
      limits(p) -
      day.entries.reduce((a, e) => a + (e.totals.cost ?? 0), 0) -
      taken.reduce((a, e) => a + (e.cost ?? 0), 0);
    for (const [j, label] of labels.entries()) {
      const candidates = rank(
        choices,
        p,
        opt,
        day,
        label,
        labels.length - j,
        used,
        stocks,
        Math.min(remaining, weekLeft, monthly[day.date.slice(0, 7)] ?? Infinity),
      );
      if (single) return candidates;
      if (!candidates.length) continue;
      const previous =
        opt.batch && label === "Obiad" && i % 2 === 1
          ? used.find((e) => e.date === days[i - 1].date && e.mealLabel === label)
          : undefined;
      const shortlist = candidates.filter((c) => c.score <= candidates[0].score + 1.5);
      const pick =
        candidates.find((c) => c.meal.id === previous?.meal.id) ?? shortlist[variation % Math.min(5, shortlist.length)];
      used.push(pick);
      reserveMeal(pick);
      remaining -= pick.cost ?? 0;
    }
  }
  return used.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      MEAL_SLOT_IDS.findIndex((l) => l === a.mealLabel) - MEAL_SLOT_IDS.findIndex((l) => l === b.mealLabel),
  );
}
