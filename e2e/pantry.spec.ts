import { test, expect } from "@playwright/test";

test("spiżarnia zapisuje termin, minimum, stratę i ostrzega o niskim stanie", async ({ page, request }, info) => {
  const name = "Zapas testowy " + info.project.name;
  const response = await request.post("/api/products", {
    data: { name, caloriesPer100g: 140, proteinPer100g: 10, fatPer100g: 4, carbsPer100g: 16 },
  });
  expect(response.ok()).toBeTruthy();
  const product = await response.json();
  try {
    await page.goto("/pantry");
    await page.getByRole("button", { name: "Dodaj zapas" }).click();
    await page.getByPlaceholder("Wyszukaj produkt do spiżarni…").fill(name);
    await page.getByRole("button", { name: new RegExp(name) }).click();
    const amount = page.getByLabel("Ilość " + name + " w gramach");
    await amount.fill("200");
    await page.getByLabel("Minimum (g)").first().fill("150");
    await page.getByLabel("Termin ważności").first().fill("2020-03-05");
    await page.getByRole("button", { name: "Dodaj zapas" }).click();
    await expect(page.getByText("Zapisano stan spiżarni", { exact: true })).toBeVisible();
    await page.reload();
    await page.getByLabel("Szukaj w spiżarni").fill(name);
    await expect(amount).toHaveValue("200");
    await expect(page.getByText("Po terminie", { exact: true })).toBeVisible();
    await page.getByText("Zarejestruj stratę").click();
    await page.getByLabel("Wyrzucona ilość w gramach").fill("75");
    await page.getByRole("button", { name: "Odlicz i zapisz stratę" }).click();
    await expect(amount).toHaveValue("125");
    await expect(page.getByText("Niski stan", { exact: true })).toBeVisible();
    await expect(page.getByText(new RegExp(name + " · 75 g"))).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  } finally {
    await request.delete("/api/pantry/" + product.id);
    await request.delete("/api/products/" + product.id);
  }
});
