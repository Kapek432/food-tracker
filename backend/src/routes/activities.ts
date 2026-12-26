import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { asyncHandler } from "../middleware/error.js";

const router = Router();
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, "Nieprawidłowa data");
const activitySchema = z.object({
  date: dateSchema,
  type: z.enum(["GYM", "RUN"]),
  gymSplit: z.enum(["UPPER", "LOWER"]).optional().nullable(),
  durationSeconds: z.number().int().positive().max(604800),
  distanceKm: z.number().finite().positive().max(10000).optional().nullable(),
}).refine((value) => value.type !== "RUN" || value.distanceKm != null, {
  message: "Podaj dystans biegu", path: ["distanceKm"],
});
const idSchema = z.coerce.number().int().positive();

router.get("/", asyncHandler(async (req, res) => {
  const date = dateSchema.parse(req.query.date);
  res.json(await prisma.activityLog.findMany({
    where: { date: new Date(`${date}T00:00:00.000Z`) }, orderBy: { createdAt: "asc" },
  }));
}));

router.post("/", asyncHandler(async (req, res) => {
  const data = activitySchema.parse(req.body);
  res.status(201).json(await prisma.activityLog.create({ data: {
    ...data, date: new Date(`${data.date}T00:00:00.000Z`),
    gymSplit: data.type === "GYM" ? data.gymSplit ?? null : null,
    distanceKm: data.type === "RUN" ? data.distanceKm : null,
  } }));
}));

router.put("/:id", asyncHandler(async (req, res) => {
  const data = activitySchema.parse(req.body);
  res.json(await prisma.activityLog.update({ where: { id: idSchema.parse(req.params.id) }, data: {
    ...data, date: new Date(`${data.date}T00:00:00.000Z`),
    gymSplit: data.type === "GYM" ? data.gymSplit ?? null : null,
    distanceKm: data.type === "RUN" ? data.distanceKm : null,
  } }));
}));

router.delete("/:id", asyncHandler(async (req, res) => {
  await prisma.activityLog.delete({ where: { id: idSchema.parse(req.params.id) } });
  res.status(204).end();
}));

export default router;
