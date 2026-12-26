import { describe, expect, it } from "vitest";
import { bestPricePerGram, costForItem, macrosForItem, roundMacros } from "../backend/src/lib/calc";
import { calculatePurchase } from "../backend/src/lib/shopping";
import { average } from "../backend/src/lib/progress";

describe("food calculations", () => {
  it("scales and rounds macros", () => {
    expect(roundMacros(macrosForItem(150, { caloriesPer100g: 100, proteinPer100g: 12.34, fatPer100g: 3.21, carbsPer100g: 20 })))
      .toEqual({ calories: 150, protein: 18.5, fat: 4.8, carbs: 30 });
  });

  it("uses the newest price per store and then the cheapest store", () => {
    const prices = [
      { storeId: 1, price: 10, weightG: 1000, recordedAt: new Date("2026-01-01") },
      { storeId: 1, price: 12, weightG: 1000, recordedAt: new Date("2026-02-01") },
      { storeId: 2, price: 5, weightG: 500, recordedAt: new Date("2026-01-15") },
    ];
    expect(bestPricePerGram(prices)).toBe(0.01);
    expect(costForItem(250, prices)).toBe(2.5);
  });

  it("subtracts pantry stock and rounds up packages", () => {
    expect(calculatePurchase(750, 100, [{ name: "opakowanie", grams: 400 }])).toEqual({
      toBuyGrams: 650,
      suggestedPackage: { name: "opakowanie", grams: 400, count: 2 },
    });
    expect(calculatePurchase(100, 120, [{ name: "opakowanie", grams: 400 }]).toBuyGrams).toBe(0);
  });

  it("calculates measurement averages without treating missing values as zero", () => {
    expect(average([80, null, 79.5])).toBe(79.75);
    expect(average([null])).toBeNull();
  });
});
