export type Sex = "MALE" | "FEMALE";
export type ActivityLevel =
  | "SEDENTARY"
  | "LIGHT"
  | "MODERATE"
  | "ACTIVE"
  | "VERY_ACTIVE";

const ACTIVITY_FACTORS: Record<ActivityLevel, number> = {
  SEDENTARY: 1.2,
  LIGHT: 1.375,
  MODERATE: 1.55,
  ACTIVE: 1.725,
  VERY_ACTIVE: 1.9,
};

export function ageFromBirthDate(birthDate: Date | string): number {
  const d = typeof birthDate === "string" ? new Date(birthDate) : birthDate;
  const diff = Date.now() - d.getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24 * 365.25));
}

// Mifflin-St Jeor
export function bmr(
  sex: Sex,
  weightKg: number,
  heightCm: number,
  ageYears: number,
): number {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * ageYears;
  return Math.round(sex === "MALE" ? base + 5 : base - 161);
}

export function tdee(bmrValue: number, activity: ActivityLevel): number {
  return Math.round(bmrValue * ACTIVITY_FACTORS[activity]);
}

export interface MacroValues {
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
}

export interface ProductMacros {
  caloriesPer100g: number;
  proteinPer100g: number;
  fatPer100g: number;
  carbsPer100g: number;
}

export function macrosForItem(
  grams: number,
  product: ProductMacros,
): MacroValues {
  const factor = grams / 100;
  return {
    calories: product.caloriesPer100g * factor,
    protein: product.proteinPer100g * factor,
    fat: product.fatPer100g * factor,
    carbs: product.carbsPer100g * factor,
  };
}

export function sumMacros(values: MacroValues[]): MacroValues {
  return values.reduce(
    (acc, v) => ({
      calories: acc.calories + v.calories,
      protein: acc.protein + v.protein,
      fat: acc.fat + v.fat,
      carbs: acc.carbs + v.carbs,
    }),
    { calories: 0, protein: 0, fat: 0, carbs: 0 },
  );
}

export function scaleMacros(m: MacroValues, factor: number): MacroValues {
  return {
    calories: m.calories * factor,
    protein: m.protein * factor,
    fat: m.fat * factor,
    carbs: m.carbs * factor,
  };
}

export function roundMacros(m: MacroValues): MacroValues {
  return {
    calories: Math.round(m.calories),
    protein: Math.round(m.protein * 10) / 10,
    fat: Math.round(m.fat * 10) / 10,
    carbs: Math.round(m.carbs * 10) / 10,
  };
}

export interface PriceRecord {
  price: number;
  weightG: number;
  storeId: number;
  recordedAt: Date;
}

// Latest price across all stores (cheapest store latest price wins for "best" cost).
export function bestPricePerGram(prices: PriceRecord[]): number | null {
  if (prices.length === 0) return null;
  // group latest by store
  const latestByStore = new Map<number, PriceRecord>();
  for (const p of prices) {
    const cur = latestByStore.get(p.storeId);
    if (!cur || p.recordedAt.getTime() > cur.recordedAt.getTime()) {
      latestByStore.set(p.storeId, p);
    }
  }
  const perGramValues = Array.from(latestByStore.values()).map(
    (p) => p.price / p.weightG,
  );
  return Math.min(...perGramValues);
}

export function costForItem(
  grams: number,
  prices: PriceRecord[],
): number | null {
  const perGram = bestPricePerGram(prices);
  if (perGram === null) return null;
  return Math.round(perGram * grams * 100) / 100;
}

// Normalize a date string (YYYY-MM-DD or ISO) to UTC midnight Date.
export function normalizeDate(input: string | Date): Date {
  const d = typeof input === "string" ? new Date(input) : input;
  return new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0),
  );
}

export function dateRangeUTC(from: string, to: string): { gte: Date; lte: Date } {
  const start = normalizeDate(from);
  const end = normalizeDate(to);
  end.setUTCHours(23, 59, 59, 999);
  return { gte: start, lte: end };
}

export function dateToISO(d: Date): string {
  return d.toISOString().slice(0, 10);
}

// Returns Monday (UTC) of the week containing the given date.
export function startOfWeekMonday(input: string | Date): Date {
  const d = normalizeDate(input);
  const dow = d.getUTCDay(); // 0=Sun..6=Sat
  const diff = dow === 0 ? -6 : 1 - dow; // shift to Monday
  d.setUTCDate(d.getUTCDate() + diff);
  return d;
}

export function endOfWeekSunday(input: string | Date): Date {
  const start = startOfWeekMonday(input);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 6);
  return end;
}

export function startOfMonthUTC(input: string | Date): Date {
  const d = normalizeDate(input);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

export function endOfMonthUTC(input: string | Date): Date {
  const d = normalizeDate(input);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0));
}

export function shiftDaysUTC(d: Date, delta: number): Date {
  const out = new Date(d);
  out.setUTCDate(out.getUTCDate() + delta);
  return out;
}

export function daysInRange(from: Date, to: Date): number {
  const ms = to.getTime() - from.getTime();
  return Math.round(ms / (1000 * 60 * 60 * 24)) + 1;
}
