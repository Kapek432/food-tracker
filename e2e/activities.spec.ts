import { expect, test } from "@playwright/test";

test("karta aktywności zapisuje bieg i pokazuje tempo", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Dzień dobry|Dobry wieczór/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Dodaj aktywność" })).toHaveCount(0);
  await page.goto("/diary?date=2098-11-15");
  await page.getByRole("button", { name: "Dodaj aktywność" }).click();
  await page.getByLabel("Rodzaj aktywności").selectOption("RUN");
  await page.getByLabel("Czas (minuty)").fill("25");
  await page.getByLabel("Sekundy", { exact: true }).fill("30");
  await page.getByLabel("Dystans (km)").fill("5,0");
  await expect(page.getByText("5:06 min/km", { exact: true })).toBeVisible();
  const saved = page.waitForResponse((response) => response.url().endsWith("/api/activities") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Zapisz aktywność" }).click();
  const response = await saved;
  const activity = await response.json();
  try {
    expect(response.status()).toBe(201);
    expect(activity.date.slice(0, 10)).toBe("2098-11-15");
    await expect(page.getByRole("heading", { name: "Dodaj aktywność" })).not.toBeVisible();
    await expect(page.getByText("5:06 min/km", { exact: true })).toBeVisible();
    await page.locator('input[type="date"]').fill("2098-11-16");
    await expect(page.getByText("5:06 min/km", { exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Dodaj aktywność" }).click();
    await expect(page.getByLabel("Data treningu")).toHaveValue("2098-11-16");
    await page.getByRole("button", { name: "Anuluj" }).click();
    await page.locator('input[type="date"]').fill("2098-11-15");
    await expect(page.getByText("5:06 min/km", { exact: true })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  } finally {
    await request.delete(`/api/activities/${activity.id}`);
  }
});
