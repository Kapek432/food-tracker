import { afterAll, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "../backend/src/app";
import { prisma } from "../backend/src/lib/prisma";

vi.mock("@google/genai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@google/genai")>();
  return { ...actual, GoogleGenAI: class {
    models = { generateContent: async () => ({ text: JSON.stringify({
      name: "Jogurt naturalny", price: 4.99, weightG: 200, storeName: " Lidl ",
      caloriesPer100g: 100, proteinPer100g: 5, fatPer100g: 2, carbsPer100g: 10,
    }) }) };
  } };
});

afterAll(async () => prisma.$disconnect());

it("returns the suggested package price, weight and store for review without changing cents", async () => {
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  try {
    const response = await request(createApp()).post("/api/ai/suggest-product")
      .send({ description: "Jogurt naturalny" }).expect(200);
    expect(response.body.product.suggestedPrice).toEqual({ price: 4.99, weightG: 200, storeName: "Lidl" });
  } finally {
    vi.unstubAllEnvs();
  }
});
