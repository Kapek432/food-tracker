import type { DiaryEntry } from "./api";
import { formatPLN } from "./utils";

/** Jedna kolejność slotów w całej aplikacji (dziennik, planer, AI). */
export const MEAL_SLOT_IDS = [
  "Śniadanie",
  "Drugie śniadanie",
  "Obiad",
  "Podwieczorek",
  "Przekąska",
  "Kolacja",
] as const;

export type MealSlotId = (typeof MEAL_SLOT_IDS)[number];

export const MEAL_SLOTS_DIARY: { id: MealSlotId; label: string }[] = MEAL_SLOT_IDS.map((id) => ({
  id,
  label: id,
}));

/** Łączy linie składników (np. z kilku wpisów w jednym slocie) — sumuje gramy per productId. */
export function mergeIngredientLines(
  lines: { productId: number; grams: number }[],
): { productId: number; grams: number }[] {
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

export function aggregateKnownCosts(
  entriesWithCost: { totals: { cost: number | null } }[],
): { sum: number; display: string | null } {
  if (entriesWithCost.length === 0) return { sum: 0, display: null };
  let sum = 0;
  let anyKnown = false;
  let allKnown = true;
  for (const e of entriesWithCost) {
    if (e.totals.cost === null) {
      allKnown = false;
    } else {
      anyKnown = true;
      sum += e.totals.cost;
    }
  }
  const rounded = Math.round(sum * 100) / 100;
  if (!anyKnown) return { sum: 0, display: null };
  const base = formatPLN(rounded);
  return { sum: rounded, display: allKnown ? base : `${base} (~)` };
}

export function slotTotals(entries: DiaryEntry[]) {
  return entries.reduce(
    (acc, e) => ({
      calories: acc.calories + e.totals.macros.calories,
      protein: acc.protein + e.totals.macros.protein,
      fat: acc.fat + e.totals.macros.fat,
      carbs: acc.carbs + e.totals.macros.carbs,
    }),
    { calories: 0, protein: 0, fat: 0, carbs: 0 },
  );
}
