import { afterEach, beforeEach, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "../backend/src/app";

vi.mock("../backend/src/lib/prisma", () => {
  const product = {
    id: 1,
    name: "Test product",
    caloriesPer100g: 100,
    proteinPer100g: 10,
    fatPer100g: 2,
    carbsPer100g: 20,
    prices: [{ storeId: 1, price: 10, weightG: 100, recordedAt: new Date("2026-11-01") }],
  };
  const food = (date: string, grams: number) => ({
    date: new Date(date),
    meal: null,
    items: [{ product, grams }],
  });
  const diary = [
    food("2026-11-30", 600),
    food("2026-12-14", 700),
    food("2026-12-21", 400),
    food("2026-12-25T18:00:00Z", 100),
    food("2026-12-26", 1000),
  ];
  const water = [
    { date: new Date("2026-12-25"), amountMl: 1500 },
    { date: new Date("2026-12-26"), amountMl: 9000 },
  ];
  const findInRange = <T extends { date: Date }>(rows: T[]) =>
    async ({ where }: { where: { date: { gte: Date; lte: Date; lt?: Date } } }) =>
      rows.filter(({ date }) => date >= where.date.gte && (where.date.lt ? date < where.date.lt : date <= where.date.lte));

  return {
    prisma: {
      diaryEntry: { findMany: findInRange(diary) },
      waterLog: { findMany: findInRange(water) },
    },
  };
});

const app = createApp();

beforeEach(() => vi.setSystemTime(new Date(2026, 11, 25, 12)));
afterEach(() => vi.useRealTimers());

it("includes today and empty elapsed days in weekly averages, excluding future entries", async () => {
  const { body } = await request(app).get("/api/stats/summary?range=week").expect(200);
  expect(body).toMatchObject({
    from: "2026-12-21",
    to: "2026-12-25",
    totals: { calories: 500, protein: 50, fat: 10, carbs: 100, cost: 50, waterMl: 1500 },
    averages: { calories: 100, protein: 10, fat: 2, carbs: 20, cost: 10, waterMl: 300 },
  });
  expect(body.days.map((day: { date: string }) => day.date)).toEqual([
    "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25",
  ]);
});

it("uses elapsed days in the current month and all calendar days in a past month", async () => {
  const current = await request(app).get("/api/stats/summary?range=month&date=2026-12-01").expect(200);
  expect(current.body).toMatchObject({ to: "2026-12-25", averages: { calories: 48, cost: 4.8 } });
  const past = await request(app).get("/api/stats/summary?range=month&date=2026-11-01").expect(200);
  expect(past.body).toMatchObject({ to: "2026-11-30", averages: { calories: 20, cost: 2 } });
  expect(past.body.days).toHaveLength(30);
});

it("compares daily averages and uses the previous calendar month", async () => {
  const week = await request(app).get("/api/stats/compare?range=week").expect(200);
  expect(week.body).toMatchObject({
    current: { to: "2026-12-25", averages: { calories: 100 } },
    previous: { from: "2026-12-14", to: "2026-12-20", averages: { calories: 100 } },
    delta: { caloriesPct: 0, costPct: 0 },
  });
  const month = await request(app).get("/api/stats/compare?range=month").expect(200);
  expect(month.body).toMatchObject({
    previous: { from: "2026-11-01", to: "2026-11-30", averages: { calories: 20 } },
    delta: { caloriesPct: 140 },
  });
});

it("respects the report start date and caps the end at today", async () => {
  const { body } = await request(app)
    .get("/api/stats/summary?range=custom&from=2026-12-24&to=2026-12-31").expect(200);
  expect(body).toMatchObject({
    from: "2026-12-24",
    to: "2026-12-25",
    totals: { calories: 100, cost: 10 },
    averages: { calories: 50, cost: 5 },
  });
  expect(body.days).toHaveLength(2);
});

it("counts distinct meal slots through today for the garden", async () => {
  const { body } = await request(app).get("/api/stats/activity").expect(200);
  expect(body.to).toBe("2026-12-25");
  expect(body.counts["2026-12-25"]).toBe(1);
  expect(body.counts["2026-12-26"]).toBeUndefined();
});

it("excludes planned entries from the top products list", async () => {
  const { body } = await request(app).get("/api/stats/top?range=week&kind=product").expect(200);
  expect(body).toMatchObject({ to: "2026-12-25", items: [{ totalGrams: 500, occurrences: 2 }] });
});
