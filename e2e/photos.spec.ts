import { test, expect } from "@playwright/test";

test("zdjęcie przepisu rozpoznaje składniki i zapamiętuje ręczną zmianę", async ({ page, request }, testInfo) => {
  const name = "Test fotografii " + testInfo.project.name;
  const ids: number[] = [];
  let mealId: number | undefined;
  try {
    for (const product of ["Ryż biały", "Pierś z kurczaka"]) {
      const result = await request.post("/api/products", {
        data: { name: product + " " + name, caloriesPer100g: 100, proteinPer100g: 10, fatPer100g: 2, carbsPer100g: 10 },
      });
      expect(result.ok()).toBeTruthy();
      ids.push((await result.json()).id);
    }
    const result = await request.post("/api/meals", { data: { name, items: ids.map(productId => ({ productId, grams: 100 })) } });
    expect(result.ok()).toBeTruthy();
    mealId = (await result.json()).id;
    await page.goto("/meals?q=" + encodeURIComponent(name));
    const cover = page.locator(".recipe-cover img");
    await expect(cover).toHaveAttribute("src", "/dishes/chickenRice.webp");
    await expect.poll(() => cover.evaluate(node => (node as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await page.getByText(name, { exact: true }).click();
    await page.getByRole("button", { name: "Zmień zdjęcie: " + name }).click();
    await page.getByLabel("Szukaj zdjęcia").fill("ryz z miesem");
    await page.getByRole("button", { name: "Ryż z mięsem", exact: true }).click();
    await page.reload();
    await expect(cover).toHaveAttribute("src", "/dishes/porkRice.webp");
    await page.getByText(name, { exact: true }).click();
    await page.getByRole("button", { name: "Zmień zdjęcie: " + name }).click();
    await page.getByRole("button", { name: /Automatycznie/ }).click();
    await page.keyboard.press("Escape");
    await expect(cover).toHaveAttribute("src", "/dishes/chickenRice.webp");
    await page.getByRole("button", { name: "Ukryj zdjęcia" }).click();
    await page.reload();
    await expect(page.getByRole("button", { name: "Pokaż zdjęcia" })).toBeVisible();
    await expect(cover).toHaveCount(0);
  } finally {
    if (mealId) await request.delete("/api/meals/" + mealId);
    for (const id of ids) await request.delete("/api/products/" + id);
  }
});

test("dziennik rozpoznaje danie z kilku wpisów i zaokrągla sumę dnia", async ({ page, request }, testInfo) => {
  const date = "2098-04-04";
  const productIds: number[] = [];
  const entryIds: number[] = [];
  try {
    for (const product of ["Ryż biały", "Pierś z kurczaka"]) {
      const result = await request.post("/api/products", {
        data: { name: product + " test dnia " + testInfo.project.name, caloriesPer100g: 101, proteinPer100g: 10, fatPer100g: 2, carbsPer100g: 10 },
      });
      expect(result.ok()).toBeTruthy();
      const { id } = await result.json();
      productIds.push(id);
      const entry = await request.post("/api/diary", { data: { date, mealLabel: "Obiad", items: [{ productId: id, grams: 40 }] } });
      expect(entry.ok()).toBeTruthy();
      entryIds.push((await entry.json()).id);
    }
    const day = await (await request.get("/api/diary?date=" + date)).json();
    expect(day.totals.macros.calories).toEqual(81);
    await page.goto("/diary?date=" + date);
    const picker = page.getByRole("button", { name: "Zmień zdjęcie: Obiad" });
    await expect(picker.locator("img")).toHaveAttribute("src", "/dishes/chickenRice.webp");
    await picker.click();
    await page.getByRole("button", { name: "Ryż z mięsem", exact: true }).click();
    await page.reload();
    await expect(picker.locator("img")).toHaveAttribute("src", "/dishes/porkRice.webp");
  } finally {
    for (const id of entryIds) await request.delete("/api/diary/" + id);
    for (const id of productIds) await request.delete("/api/products/" + id);
  }
});
