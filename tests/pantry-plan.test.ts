import { it, expect, afterAll } from "vitest";
import request from "supertest";
import { createApp } from "../backend/src/app";
import { prisma } from "../backend/src/lib/prisma";
const app = createApp();
afterAll(() => prisma.$disconnect());

it("odlicza raz, przelicza gramaturę i zwraca rzeczywiste zużycie", async () => {
  const p = await prisma.product.create({
    data: { name: "Test " + Date.now(), caloriesPer100g: 200, proteinPer100g: 10, fatPer100g: 1, carbsPer100g: 40 },
  });
  const path = "/api/pantry/" + p.id;
  const amounts = async () => (await prisma.pantryStock.findUniqueOrThrow({ where: { productId: p.id } })).quantityG;
  const items = (grams: number) => [{ productId: p.id, grams }];
  try {
    await request(app).put(path).send({ quantityG: 100, minimumG: 30, expiresOn: "2026-02-31" }).expect(400);
    await request(app).put(path).send({ quantityG: 100, minimumG: 30, expiresOn: "2099-12-01" }).expect(200);
    const { body } = await request(app)
      .post("/api/diary")
      .send({ date: "2020-04-04", items: items(50), useStock: true })
      .expect(201);
    const entry = "/api/diary/" + body.id;
    expect(await amounts()).toBe(50);
    await request(app)
      .put(entry + "/stock")
      .send({ use: true })
      .expect(200);
    expect(await amounts()).toBe(50);
    await request(app)
      .patch(entry)
      .send({ items: items(150) })
      .expect(200);
    expect(await amounts()).toBe(0);
    await request(app).delete(entry).expect(200);
    expect(await amounts()).toBe(100);
    await request(app).post("/api/pantry/waste").send({ productId: p.id, grams: 101 }).expect(409);
    await request(app).post("/api/pantry/waste").send({ productId: p.id, grams: 25 }).expect(201);
    expect(await amounts()).toBe(75);
    for (const date of ["2099-12-01", "2099-12-02"]) {
      await request(app)
        .post("/api/diary")
        .send({ date, items: items(35) })
        .expect(201);
    }
    const preview = await request(app).get("/api/shopping-list?from=2099-12-01&to=2099-12-02").expect(200);
    expect(preview.body.items.find((i: { product: { id: number } }) => i.product.id === p.id)).toMatchObject({
      pantryGrams: 35,
      toBuyGrams: 35,
    });
  } finally {
    await prisma.diaryEntry.deleteMany({ where: { items: { some: { productId: p.id } } } });
    await prisma.wasteLog.deleteMany({ where: { name: p.name } });
    await prisma.product.delete({ where: { id: p.id } });
  }
});
it("wycofuje cały plan przy konflikcie i pozwala cofnąć udany zapis", async () => {
  const meal = await prisma.meal.findFirstOrThrow();
  const row = { date: "2099-10-19", mealLabel: "Test " + Date.now(), mealId: meal.id, portions: 1 };
  const where = { mealLabel: row.mealLabel };
  try {
    await request(app).post("/api/diary/plan").send([row, row]).expect(409);
    expect(await prisma.diaryEntry.count({ where })).toBe(0);
    const { body } = await request(app).post("/api/diary/plan").send([row]).expect(201);
    await request(app).post("/api/diary/undo-add").send(body.ids).expect(204);
    expect(await prisma.diaryEntry.count({ where })).toBe(0);
  } finally {
    await prisma.diaryEntry.deleteMany({ where });
  }
});
