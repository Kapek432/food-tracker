import { describe, it, expect } from "vitest";
import { propose, sections, type Options, type Sources } from "../frontend/src/lib/planning";
import type { DiaryDay, Meal, Profile, PantryStock } from "../frontend/src/lib/api";
const options: Options = {
  excluded: "",
  preferred: "",
  favoritesOnly: false,
  minutes: "",
  fresh: false,
  available: false,
  batch: false,
  cheap: false,
};
const day: DiaryDay = {
  date: "2026-12-27",
  entries: [],
  totals: { macros: { calories: 0, protein: 0, fat: 0, carbs: 0 }, cost: 0 },
};
function meal(id: number, name: string, cost: number | null): Meal {
  return {
    id,
    name,
    prepPortions: 2,
    prepTimeMin: 15,
    items: [{ productId: id, grams: 200, product: { name } }],
    perPortion: { cost, macros: { calories: 500, protein: 40, fat: 10, carbs: 50 } },
  } as Meal;
}
const src: Sources = {
  profile: { calorieGoal: 500, mealsPerDay: 1, budgetDaily: 10 } as Profile,
  meals: [meal(1, "Jabłko", 3), meal(2, "Ryż", 5), meal(3, "Kasza", null)],
  history: [],
  stocks: [],
  feedback: {},
};
describe("jadłospis", () => {
  it("uses favorites, ratings and normalized exclusions and preserves unknown costs", () => {
    const choices = propose(src, { ...options, preferred: "ryz" }, [day], "Obiad");
    expect(choices.map((c) => c.meal.id)).toEqual([2, 1]);
    expect(
      propose(src, { ...options, excluded: "jablko", minutes: "16" }, [day], "Obiad").map((c) => c.meal.id),
    ).toEqual([2]);
    expect(propose(src, { ...options, minutes: "10" }, [day], "Obiad")).toEqual([]);
    expect(
      propose(
        { ...src, meals: [{ ...src.meals[0], isFavorite: true }, src.meals[1]] },
        { ...options, favoritesOnly: true },
        [day],
        "Obiad",
      ),
    ).toHaveLength(1);
    expect(
      propose({ ...src, profile: {} as Profile }, options, [day], "Obiad").find((c) => c.meal.id === 3)?.cost,
    ).toBeNull();
  });
  it("allocates pantry grams once, scales prepared recipes and respects expiry", () => {
    const stocks = [
      { productId: 1, quantityG: 100, expiresOn: day.date },
      { productId: 2, quantityG: 100, expiresOn: "2026-12-26" },
    ] as PantryStock[];
    const choices = propose(
      { ...src, stocks },
      { ...options, available: true },
      [day, { ...day, date: "2026-12-28" }],
      null,
    );
    expect(choices).toHaveLength(1);
    expect(choices[0]).toMatchObject({ portions: 1, meal: { id: 1 }, urgent: true });
    expect(stocks[0].quantityG).toBe(100);
  });
  it("keeps locked meals and avoids occupied sections and overspending", () => {
    expect(sections(3)).toEqual(["Śniadanie", "Obiad", "Kolacja"]);
    const one = propose(src, options, [day], null);
    expect(propose(src, options, [day], null, one, 1)).toEqual(one);
    expect(propose(src, options, [day], null, [], 0, 1)).toHaveLength(0);
    expect(
      propose(
        src,
        options,
        [{ ...day, entries: [{ mealLabel: "Śniadanie", ingredientLines: [], totals: { cost: 2 } }] } as DiaryDay],
        null,
      ),
    ).toHaveLength(0);
  });
});
