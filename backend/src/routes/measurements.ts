import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { asyncHandler, HttpError } from "../middleware/error.js";
import { bodyMeasurementPatchSchema, bodyMeasurementSchema } from "../schemas/index.js";
import { normalizeDate } from "../lib/calc.js";
import { average } from "../lib/progress.js";

const router = Router();

async function ensureProfile() {
  return (await prisma.userProfile.findFirst()) ?? prisma.userProfile.create({ data: {} });
}

router.get("/", asyncHandler(async (req, res) => {
  const profile = await ensureProfile();
  const from = req.query.from ? normalizeDate(String(req.query.from)) : undefined;
  const to = req.query.to ? normalizeDate(String(req.query.to)) : undefined;
  if (to) to.setUTCHours(23, 59, 59, 999);
  const items = await prisma.bodyMeasurement.findMany({
    where: { profileId: profile.id, ...(from || to ? { date: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}) },
    orderBy: { date: "asc" },
  });
  res.json(items);
}));

router.get("/trend", asyncHandler(async (req, res) => {
  const profile = await ensureProfile();
  const days = Math.min(3650, Math.max(7, Number(req.query.days ?? 90) || 90));
  const from = new Date();
  from.setUTCHours(0, 0, 0, 0);
  from.setUTCDate(from.getUTCDate() - days + 1);
  const items = await prisma.bodyMeasurement.findMany({
    where: { profileId: profile.id, date: { gte: from } },
    orderBy: { date: "asc" },
  });
  const withWeight = items.filter((item) => item.weightKg != null);
  const first = withWeight.at(0)?.weightKg ?? null;
  const latest = withWeight.at(-1)?.weightKg ?? null;
  res.json({
    days,
    items,
    firstWeightKg: first,
    latestWeightKg: latest,
    changeKg: first != null && latest != null ? Math.round((latest - first) * 100) / 100 : null,
    average7Kg: average(withWeight.slice(-7).map((item) => item.weightKg)),
    average30Kg: average(withWeight.slice(-30).map((item) => item.weightKg)),
    targetWeightKg: profile.targetWeightKg,
  });
}));

router.post("/", asyncHandler(async (req, res) => {
  const profile = await ensureProfile();
  const data = bodyMeasurementSchema.parse(req.body);
  const date = normalizeDate(data.date);
  const values = {
    weightKg: data.weightKg ?? null,
    waistCm: data.waistCm ?? null,
    chestCm: data.chestCm ?? null,
    hipsCm: data.hipsCm ?? null,
    thighCm: data.thighCm ?? null,
    armCm: data.armCm ?? null,
  };
  const measurement = await prisma.$transaction(async (tx) => {
    const result = await tx.bodyMeasurement.upsert({
      where: { profileId_date: { profileId: profile.id, date } },
      create: { profileId: profile.id, date, ...values },
      update: values,
    });
    if (data.weightKg != null) await tx.userProfile.update({ where: { id: profile.id }, data: { weightKg: data.weightKg } });
    return result;
  });
  res.status(201).json(measurement);
}));

router.patch("/:id", asyncHandler(async (req, res) => {
  const current = await prisma.bodyMeasurement.findUnique({ where: { id: Number(req.params.id) } });
  if (!current) throw new HttpError(404, "Pomiar nie istnieje");
  const data = bodyMeasurementPatchSchema.parse(req.body);
  const { date, ...values } = data;
  const measurement = await prisma.bodyMeasurement.update({
    where: { id: current.id },
    data: { ...values, ...(date ? { date: normalizeDate(date) } : {}) },
  });
  res.json(measurement);
}));

router.delete("/:id", asyncHandler(async (req, res) => {
  await prisma.bodyMeasurement.delete({ where: { id: Number(req.params.id) } });
  res.status(204).end();
}));

export default router;
