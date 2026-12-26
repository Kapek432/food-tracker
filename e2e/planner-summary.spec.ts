import { expect, test } from "@playwright/test";
import { todayISO } from "../frontend/src/lib/utils";

test("planer sumuje wpisy oddzielnie dla każdego posiłku", async ({ page }) => {
  const date = todayISO();
  const entry = (id: number, mealLabel: string, cost: number | null) => ({
    id, date, mealLabel, meal: null, portions: 1,
    items: [{ product: { name: "Produkt " + id }, grams: 100 }],
    ingredientLines: [{ productId: id, grams: 100 }],
    totals: { macros: { calories: 120, protein: 7.3, fat: 4, carbs: 14 }, cost },
  });
  const entries = [
    entry(1, "Śniadanie", 2.45), entry(2, "Śniadanie", 1.05),
    entry(3, "Obiad", 5), entry(4, "Obiad", null), entry(5, "Kolacja", null),
  ];
  await page.route("**/api/diary/week?*", route => route.fulfill({ json: { days: [{ date, entries }] } }));
  await page.goto("/planner");
  const breakfast = page.getByRole("region", { name: "Śniadanie", exact: true });
  for (const text of ["Razem 240 kcal", "B 14,6 g", "T 8 g", "W 28 g", "3,50 zł"]) {
    await expect(breakfast.getByText(text, { exact: true })).toBeVisible();
  }
  await expect(page.getByRole("region", { name: "Obiad" }).getByText("5,00 zł (~)")).toBeVisible();
  await expect(page.getByRole("region", { name: "Kolacja" }).getByText("Brak wyceny")).toBeVisible();
  await expect(page.getByRole("region", { name: "Drugie śniadanie" })).not.toContainText("Razem");
});
