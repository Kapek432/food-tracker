import { expect, test } from "@playwright/test";

test.beforeEach(async ({ request }) => {
  await request.get("/api/health");
});

test("responsywny układ nie przewija strony poziomo", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("main")).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("mobilna akcja Dodaj otwiera właściwy slot dziennika", async ({ page }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith("mobile"), "Scenariusz nawigacji mobilnej");
  await page.goto("/");
  await page.getByRole("link", { name: "Dodaj posiłek do dziennika" }).click();
  await expect(page).toHaveURL(/\/diary\?date=/);
  await expect(page.getByRole("heading", { name: /Dodaj do: Śniadanie/ })).toBeVisible();
  await page.getByRole("button", { name: "Anuluj" }).click();
  await expect(page.getByRole("button", { name: "Otwórz pozostałe sekcje" })).toBeVisible();
});

test("zapis pomiaru aktualizuje historię postępów", async ({ page }) => {
  await page.goto("/progress");
  await page.getByLabel("Waga (kg)").fill("81.2");
  await page.getByRole("button", { name: "Zapisz pomiar" }).click();
  await expect(page.getByText("81,2 kg", { exact: true }).first()).toBeVisible();
});

test("planer i lista zakupów są dostępne bez przeciążenia widoku", async ({ page }) => {
  await page.goto("/planner");
  await expect(page.getByRole("heading", { name: "Planer" })).toBeVisible();
  await page.goto("/shopping-list");
  await expect(page.getByRole("heading", { name: "Lista zakupów" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Utwórz listę roboczą|Wygeneruj ponownie/ }).first()).toBeVisible();
});

test("waga po przygotowaniu przelicza kalorie przepisu i wpisu w gramach", async ({ page, request }, testInfo) => {
  const suffix = testInfo.project.name;
  const productName = `000 Waga przepisu ${suffix}`;
  const mealName = `000 Gotowy przepis ${suffix}`;
  const product = await request.post("/api/products", {
    data: { name: productName, caloriesPer100g: 100, proteinPer100g: 10, fatPer100g: 2, carbsPer100g: 10 },
  });
  expect(product.ok()).toBeTruthy();

  await page.goto("/meals");
  await page.getByRole("button", { name: "Nowy posiłek" }).first().click();
  const recipe = page.getByRole("dialog");
  await recipe.getByLabel("Nazwa posiłku").fill(mealName);
  await recipe.getByRole("button", { name: new RegExp(productName) }).click();
  await recipe.getByPlaceholder("g", { exact: true }).first().fill("500");
  await recipe.getByLabel("Porcje (meal-prep)").fill("2");
  const weight = recipe.getByLabel("Waga po przygotowaniu (g)");
  await expect(weight).toHaveAttribute("placeholder", "500");
  await expect(recipe.getByText("100 kcal / 100 g", { exact: true }).last()).toBeVisible();
  await weight.fill("400,0");
  await expect(recipe.getByText("125 kcal / 100 g", { exact: true })).toBeVisible();
  await recipe.getByRole("button", { name: "Utwórz posiłek" }).click();
  await expect(page.getByText(mealName, { exact: true })).toBeVisible();

  await page.goto("/diary?date=2099-12-12");
  await page.getByRole("button", { name: "Dodaj", exact: true }).first().click();
  const diary = page.getByRole("dialog");
  await expect(diary.getByPlaceholder("Szukaj produktu…")).toBeVisible();
  await diary.getByRole("button", { name: "Z bazy posiłków" }).click();
  await diary.getByRole("button", { name: new RegExp(mealName) }).click();
  await diary.getByLabel("Waga gotowego posiłku (g)").fill("100");
  const baseline = await (await request.get("/api/diary?date=2099-12-12")).json();
  await expect(diary.locator(".day-preview")).toContainText((baseline.totals.macros.calories + 125) + " kcal");
  const logged = page.waitForResponse((response) =>
    response.url().endsWith("/api/diary") && response.request().method() === "POST",
  );
  await diary.getByRole("button", { name: "Dodaj do dziennika" }).click();
  const entry = await logged;
  expect(entry.ok()).toBeTruthy();
  expect(await entry.json()).toMatchObject({
    portions: 0.5,
    totals: { macros: { calories: 125, protein: 12.5 } },
  });

  await page.goto("/meals");
  await page.getByText(mealName, { exact: true }).click();
  await expect(weight).toHaveValue("400");
  await weight.clear();
  await recipe.getByRole("button", { name: "Zapisz", exact: true }).click();
  await expect(page.getByText("500 g po przygotowaniu · 100 kcal / 100 g").first()).toBeVisible();
});

test("instrukcja posiłku zapisuje Markdown i otwiera się w podglądzie", async ({ page, request }, testInfo) => {
  const products = await request.get("/api/products?pageSize=1");
  expect(products.ok()).toBeTruthy();
  const product = (await products.json()).items[0];
  const name = `Instrukcja Markdown ${testInfo.project.name}`;
  const response = await request.post("/api/meals", {
    data: { name, items: [{ productId: product.id, grams: 100 }] },
  });
  expect(response.ok()).toBeTruthy();
  const meal = await response.json();
  const markdown = [
    "## Przygotowanie",
    "",
    "1. Pokrój składniki.",
    "2. Smaż przez **5 minut**.",
    "",
    "| Etap | Czas |",
    "| --- | --- |",
    "| Smażenie | 5 min |",
    "",
    "<div data-markdown-html>Surowy HTML</div>",
  ].join("\n");

  try {
    await page.goto(`/meals?q=${encodeURIComponent(name)}`);
    const cardName = page.getByText(name, { exact: true });
    await cardName.click();
    const dialog = page.getByRole("dialog");
    const editor = dialog.getByRole("textbox", { name: "Instrukcja wykonania" });
    await editor.fill(markdown);
    await dialog.getByRole("tab", { name: "Podgląd" }).click();
    const preview = dialog.getByRole("tabpanel", { name: "Podgląd" });
    await expect(preview.getByRole("heading", { name: "Przygotowanie" })).toBeVisible();
    await expect(preview.locator("ol > li")).toHaveCount(2);
    await expect(preview.locator("strong")).toHaveText("5 minut");
    await expect(preview.getByRole("cell", { name: "Smażenie" })).toBeVisible();
    await expect(preview.locator("[data-markdown-html]")).toHaveCount(0);
    await dialog.getByRole("button", { name: "Zapisz", exact: true }).click();
    await expect(dialog).toBeHidden();

    await page.reload();
    await cardName.click();
    await expect(preview.getByRole("heading", { name: "Przygotowanie" })).toBeVisible();
    await dialog.getByRole("tab", { name: "Markdown" }).click();
    await expect(editor).toHaveValue(markdown);
    await editor.clear();
    await dialog.getByRole("button", { name: "Zapisz", exact: true }).click();
    await expect(dialog).toBeHidden();
    expect(await (await request.get(`/api/meals/${meal.id}`)).json()).toMatchObject({ instructions: null });
  } finally {
    await request.delete(`/api/meals/${meal.id}`);
  }
});

test("przepis można przypiąć do zrobienia i odpiąć po odświeżeniu", async ({ page, request }, testInfo) => {
  const products = await request.get("/api/products?pageSize=1");
  expect(products.ok()).toBeTruthy();
  const product = (await products.json()).items[0];
  const name = `Przepis do zrobienia ${testInfo.project.name}`;
  const response = await request.post("/api/meals", {
    data: { name, isFavorite: true, items: [{ productId: product.id, grams: 100 }] },
  });
  expect(response.ok()).toBeTruthy();
  const meal = await response.json();

  try {
    await page.goto(`/meals?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name: `Dodaj ${name} do listy „Do zrobienia”` }).click();
    const unpin = page.getByRole("button", { name: `Usuń ${name} z listy „Do zrobienia”` });
    await expect(unpin).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await page.getByRole("button", { name: "Do zrobienia", exact: true }).click();
    await page.reload();
    await expect(unpin).toBeVisible();
    await unpin.click();
    await expect(page.getByText("Brak pasujących posiłków")).toBeVisible();

    await page.getByRole("button", { name: "Ulubione", exact: true }).click();
    await expect(page.getByText(name, { exact: true })).toBeVisible();
  } finally {
    await request.delete(`/api/meals/${meal.id}`);
  }
});

test("lista robocza może zostać odhaczona i dodana do spiżarni", async ({ request }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith("desktop"), "Wystarczy jeden przebieg zapisu na izolowanej bazie");
  const products = await request.get("/api/products?page=1&pageSize=1");
  expect(products.ok()).toBeTruthy();
  const product = (await products.json()).items[0];
  expect(product).toBeTruthy();

  const created = await request.post("/api/shopping-list/lists", { data: { from: "2099-01-01", to: "2099-01-07", name: "E2E" } });
  expect(created.ok()).toBeTruthy();
  const list = await created.json();
  const added = await request.post(`/api/shopping-list/lists/${list.id}/items`, { data: { productId: product.id, quantity: 125, unit: "GRAM" } });
  expect(added.ok()).toBeTruthy();
  const item = await added.json();
  expect((await request.patch(`/api/shopping-list/items/${item.id}`, { data: { checked: true } })).ok()).toBeTruthy();
  const completed = await request.post("/api/pantry/complete-shopping", { data: { shoppingListId: list.id, checkedOnly: true } });
  expect(completed.ok()).toBeTruthy();
  expect((await completed.json()).addedGrams).toBe(125);
  const pantry = await (await request.get("/api/pantry")).json();
  expect(pantry.find((stock: { productId: number; quantityG: number }) => stock.productId === product.id)?.quantityG).toBeGreaterThanOrEqual(125);
});
