import { afterAll, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../backend/src/app";
import { prisma } from "../backend/src/lib/prisma";
const app = createApp();

afterAll(async () => prisma.$disconnect());

it("persists running time and distance, then allows editing to a gym workout and deleting", async () => {
  const created = await request(app).post("/api/activities").send({ date: "2026-11-15", type: "RUN", durationSeconds: 1530, distanceKm: 5 }).expect(201);
  const id = created.body.id;
  try {
    expect(created.body).toMatchObject({ durationSeconds: 1530, distanceKm: 5, type: "RUN" });
    const listed = await request(app).get("/api/activities?date=2026-11-15").expect(200);
    expect(listed.body.some((item: { id: number }) => item.id === id)).toBe(true);
    const updated = await request(app).put(`/api/activities/${id}`).send({ date: "2026-11-14", type: "GYM", durationSeconds: 3600 }).expect(200);
    expect(updated.body).toMatchObject({ type: "GYM", durationSeconds: 3600, distanceKm: null });
    const oldDay = await request(app).get("/api/activities?date=2026-11-15").expect(200);
    expect(oldDay.body.some((item: { id: number }) => item.id === id)).toBe(false);
  } finally {
    await request(app).delete(`/api/activities/${id}`).expect(204);
  }
});

it("rejects missing running distance, zero duration and impossible dates", async () => {
  for (const body of [
    { date: "2026-11-15", type: "RUN", durationSeconds: 60 },
    { date: "2026-11-15", type: "RUN", durationSeconds: 60, distanceKm: 0 },
    { date: "2026-11-15", type: "GYM", durationSeconds: 0 },
    { date: "2026-02-30", type: "GYM", durationSeconds: 60 },
  ]) await request(app).post("/api/activities").send(body).expect(400);
});

it("stores the gym split, allows changing it, and clears it for running", async () => {
  const response = await request(app).post("/api/activities").send({ date: "2026-11-15", type: "GYM", durationSeconds: 3600, gymSplit: "UPPER" }).expect(201);
  const id = response.body.id;
  try {
    expect(response.body.gymSplit).toBe("UPPER");
    const lower = await request(app).put(`/api/activities/${id}`).send({ date: "2026-11-15", type: "GYM", durationSeconds: 2700, gymSplit: "LOWER" }).expect(200);
    expect(lower.body.gymSplit).toBe("LOWER");
    const listed = await request(app).get("/api/activities?date=2026-11-15").expect(200);
    expect(listed.body.find((item: { id: number }) => item.id === id).gymSplit).toBe("LOWER");
    const run = await request(app).put(`/api/activities/${id}`).send({ date: "2026-11-15", type: "RUN", durationSeconds: 1500, distanceKm: 5, gymSplit: "LOWER" }).expect(200);
    expect(run.body.gymSplit).toBeNull();
  } finally {
    await request(app).delete(`/api/activities/${id}`).expect(204);
  }
});
