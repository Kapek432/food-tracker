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
