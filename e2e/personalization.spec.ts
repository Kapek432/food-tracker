import { test, expect } from "@playwright/test";

test("ustawienia, ukrywanie kart, wyszukiwarka i kalendarz", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("button", { name: "Szałwia" }).click();
  await page.getByLabel("Tryb kompaktowy").check();
  await page.getByLabel("Nawodnienie", { exact: true }).uncheck();
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-palette", "sage");
  await expect(page.locator("html")).toHaveClass(/compact/);
  await expect(page.getByText("Bilans dnia", { exact: true })).toBeVisible();
  await expect(page.locator(".water-widget")).toHaveCount(0);
  await page.keyboard.press("Control+k");
  const search = page.getByRole("searchbox");
  await search.fill("statystyki");
  await search.press("Enter");
  await page.getByText("Analiza i kalendarz").click();
  const grid = page.getByTestId("activity-grid");
  await expect(grid).toBeVisible();
  expect(await grid.evaluate((el) => getComputedStyle(el).gridTemplateRows.split(" ").length)).toBe(7);
  await page.getByLabel("Miara kalendarza").selectOption("minutes");
  await page.getByRole("button", { name: "Ten miesiąc" }).click();
  await expect(page.getByText(/Twój miesiąc/)).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  ).toBeLessThanOrEqual(1);
});
test("plan tygodnia, blokowanie i cofnięcie", async ({ page, request }) => {
  await page.goto("/planner");
  await page.getByLabel("Następny tydzień").click();
  await expect(page).toHaveURL(/planner\?date=/);
  const selected = new URL(page.url()).searchParams.get("date");
  await expect(
    page.locator("nav[aria-label='Nawigacja mobilna'] a[aria-label='Dodaj posiłek do dziennika']"),
  ).toHaveAttribute("href", expect.stringContaining("date=" + selected));
  await page.getByRole("button", { name: "Ułóż jadłospis" }).click();
  const lock = page.getByRole("button", { name: /Zablokuj:/ }).first();
  await lock.click();
  const name = await lock.getAttribute("aria-label");
  await page.getByText("Ułóż ponownie").click();
  await expect(
    page
      .locator("button[aria-pressed=true]")
      .filter({ has: page.locator("svg.lucide-lock") })
      .first(),
  ).toHaveAttribute("aria-label", name!);
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/diary/plan"));
  await page.getByText(/Zapisz jadłospis/).click();
  const response = await saved;
  expect(response.status()).toBe(201);
  const ids = (await response.json()).ids;
  try {
    const undone = page.waitForResponse((r) => r.url().endsWith("/api/diary/undo-add"));
    await page.getByRole("button", { name: "Cofnij", exact: true }).click();
    expect((await undone).status()).toBe(204);
  } finally {
    await request.post("/api/diary/undo-add", { data: ids });
  }
});
test("własne zdjęcie i szybka zmiana gramów", async ({ page, request }) => {
  const id = (await (await request.get("/api/products?pageSize=1")).json()).items[0].id;
  const date = "2097-10-03";
  const entry = await (
    await request.post("/api/diary", { data: { date, mealLabel: "Obiad", items: [{ productId: id, grams: 120 }] } })
  ).json();
  try {
    await page.goto("/diary?date=" + date);
    const photo = page.getByRole("button", { name: "Zmień zdjęcie: Obiad" });
    await photo.click();
    await page.getByLabel(/Własne zdjęcie/).setInputFiles("frontend/public/dishes/spinachPasta.webp");
    await expect(photo.locator("img")).toHaveAttribute("src", /^data:image/);
    await page.reload();
    await expect(photo.locator("img")).toHaveAttribute("src", /^data:image/);
    const edit = page.getByRole("button", { name: /Zmień ilość:/ }).first();
    await edit.click();
    await page.getByLabel("Gramatura", { exact: true }).fill("45,5");
    await page.getByRole("button", { name: "Zapisz", exact: true }).click();
    await expect(edit).toHaveText("45,5 g");
    await page.getByRole("button", { name: "Cofnij", exact: true }).click();
    await expect(edit).toHaveText("120 g");
  } finally {
    await request.delete("/api/diary/" + entry.id);
  }
});

test("wyszukiwanie produktu, propozycje dnia i historia", async ({ page, request }) => {
  const product = (await (await request.get("/api/products?pageSize=1")).json()).items[0];
  await page.goto("/");
  await expect(page.getByText("Bilans dnia", { exact: true })).toBeVisible();
  await page.keyboard.press("Control+k");
  await page.getByRole("searchbox").fill(product.name);
  await page
    .getByRole("dialog")
    .getByRole("button")
    .filter({ hasText: product.name })
    .filter({ hasText: "Produkt" })
    .first()
    .click();
  await expect(page.getByRole("dialog")).toContainText("Edytuj produkt");
  await page.goto("/diary?date=2097-11-12");
  await page.getByRole("button", { name: "Uzupełnij dzień" }).click();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Dodaj", exact: true }).first()).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Dodaj", exact: true }).first().click();
  await page.getByText("Ostatnio jedzone").click();
  await expect(page.getByRole("dialog").getByText("Dodaj", { exact: true }).first()).toBeVisible();
});
