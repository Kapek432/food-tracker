import { afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../backend/src/app";
import { prisma } from "../backend/src/lib/prisma";

const app = createApp();

describe("local API access", () => {
  it.each(["localhost:5173", "127.0.0.1:5180"])("accepts requests through %s", async (host) => {
    const response = await request(app).get("/api/health")
      .set("Host", host).set("Origin", `http://${host}`).expect(200);
    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it.each(["https://example.org", "null", "http://localhost:9000"])("rejects origin %s", async (origin) => {
    await request(app).post("/api/backup/import/preview")
      .set("Host", "localhost:5173").set("Origin", origin).send({}).expect(403);
  });

  it("rejects a non-local host even without an Origin header", async () => {
    await request(app).get("/api/health").set("Host", "localhost.example.org:3001").expect(403);
  });
});

describe("roadmap API", () => {
  it("creates a product with its reviewed price and reuses the selected store", async () => {
    const store = await prisma.store.findFirstOrThrow();
    const response = await request(app).post("/api/products").send({
      name: "AI price test", caloriesPer100g: 100, proteinPer100g: 5, fatPer100g: 2, carbsPer100g: 10,
      initialPrice: { storeName: store.name, price: 4.99, weightG: 200 },
    }).expect(201);
    try {
      expect(response.body.prices).toHaveLength(1);
      expect(response.body.prices[0]).toMatchObject({ storeId: store.id, price: 4.99, weightG: 200 });
      expect(response.body.pricePer100g).toBe(2.5);
    } finally {
      await prisma.product.delete({ where: { id: response.body.id } });
    }
  });

  it("rejects incomplete price details before creating a product", async () => {
    await request(app).post("/api/products").send({
      name: "Invalid AI price", caloriesPer100g: 100, proteinPer100g: 5, fatPer100g: 2, carbsPer100g: 10,
      initialPrice: { storeName: "Test", price: 4.99, weightG: 0 },
    }).expect(400);
  });
  it("reports health", async () => {
    const response = await request(app).get("/api/health").expect(200);
    expect(response.body.status).toBe("ok");
  });

  it("returns paginated products", async () => {
    const response = await request(app).get("/api/products?page=1&pageSize=5").expect(200);
    expect(response.body).toEqual(expect.objectContaining({ page: 1, pageSize: 5, total: expect.any(Number) }));
    expect(response.body.items.length).toBeLessThanOrEqual(5);
  });

  it("returns a whole planner week in one request", async () => {
    const response = await request(app).get("/api/diary/week?start=2026-08-24").expect(200);
    expect(response.body.days).toHaveLength(7);
    expect(response.body.days[0].date).toBe("2026-08-24");
    expect(response.body.days[6].date).toBe("2026-08-30");
  });

  it("exports a versioned backup and exposes migrated tables", async () => {
    const response = await request(app).get("/api/backup/export").expect(200);
    expect(response.body.schemaVersion).toBe(1);
    const preview = await request(app).post("/api/backup/import/preview").send(response.body).expect(200);
    expect(preview.body.counts.products).toBe(response.body.data.products.length);
    expect(preview.body.counts.meals).toBe(response.body.data.meals.length);
    const tables = await prisma.$queryRawUnsafe<Array<{ name: string }>>("SELECT name FROM sqlite_master WHERE type='table'");
    expect(tables.map((table) => table.name)).toEqual(expect.arrayContaining(["ShoppingList", "PantryStock", "BodyMeasurement"]));
  });

  it("exposes saved shopping lists, pantry and measurements", async () => {
    expect((await request(app).get("/api/shopping-list/lists").expect(200)).body).toEqual(expect.any(Array));
    expect((await request(app).get("/api/pantry").expect(200)).body).toEqual(expect.any(Array));
    expect((await request(app).get("/api/measurements/trend?days=30").expect(200)).body).toEqual(expect.objectContaining({ days: 30, items: expect.any(Array) }));
  });

  it("rejects an unknown local EAN without treating it as a product", async () => {
    await request(app).get("/api/products/barcode/0000000000000").expect(404);
  });
});

afterAll(async () => prisma.$disconnect());
