import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { dishes, identifyDish, slotDish } from "../frontend/src/lib/dishes";
import type { DiaryEntry } from "../frontend/src/lib/api";

describe("local dish photos", () => {
  it.each([
    ["", ["Ryż biały", "Pierś z kurczaka", "Marchew", "Kapusta"], "chickenRice"],
    ["", ["Płatki owsiane górskie", "Mleko 1.5", "Kakao"], "chocolateOats"],
    ["", ["Mleko 0,5", "Kakao"], "cocoa"],
    ["", ["PŁATKI OWSIANE", "Marchew", "Jabłko", "Cynamon"], "porridge"],
    ["", ["Ryż do sushi", "Nori (płaty wodorostów)", "Paluszki surimi"], "surimi"],
    ["", ["Makaron pełnoziarnisty", "Szpinak", "Koncentrat pomidorowy"], "spinachPasta"],
    ["", ["Jajko", "Makaron", "Boczek"], "carbonara"],
    ["Stromboli", ["Cukinia", "Gouda", "Koncentrat pomidorowy"], "zucchini"],
    ["Stromboli z pieczarkami", ["Mąka", "Drożdże", "Gouda", "Koncentrat pomidorowy"], "mushrooms"],
    ["Mini calzone", ["Mąka", "Drożdże", "Gouda", "Koncentrat pomidorowy"], "calzone"],
    ["", ["Olej", "Woda", "Sól"], null],
    ["", ["Mleko owsiane"], "milk"],
    ["", ["Ryż", "Mleko", "Cynamon", "Jabłko"], "appleRice"],
    ["", ["Tost", "Jajko", "Mleko"], "frenchToast"],
    ["", ["Mleko", "Jajko", "Mąka"], "plainCrepes"],
    ["", [], null],
  ] as const)("matches %s %j", (name, products, key) => {
    expect(identifyDish(name, [...products])).toBe(key);
    expect(identifyDish(name, [...products].reverse())).toBe(key);
  });

  it("uses the same preference for a combination across entries and portion sizes", () => {
    const makeEntry = (productId: number, name: string, grams: number) => ({
      items: [{ product: { name } }], ingredientLines: [{ productId, grams }], totals: { macros: { calories: grams } },
    }) as DiaryEntry;
    const milk = makeEntry(2, "Mleko", 200);
    const cocoa = makeEntry(1, "Kakao", 12);
    expect(slotDish([milk, cocoa]).dish).toBe("cocoa");
    expect(slotDish([milk, cocoa]).key).toBe(slotDish([cocoa, makeEntry(2, "Mleko", 300), milk]).key);
  });

  it("keeps a named recipe and its photo preference with side dishes", () => {
    const recipe = { meal: { id: 8, name: "Domowy obiad", ingredientNames: ["Ryż", "Kurczak"] },
      items: [], totals: { macros: { calories: 500 } } } as DiaryEntry;
    const side = { items: [{ product: { name: "Pierogi" } }], totals: { macros: { calories: 40 } } } as DiaryEntry;
    expect(slotDish([side, recipe])).toMatchObject({ title: "Domowy obiad", dish: "chickenRice", key: "meal-8" });
  });

  it("ships every picture in the picker", () => {
    for (const id of Object.keys(dishes)) expect(existsSync("frontend/public/dishes/" + id + ".webp")).toBe(true);
  });
});
