import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { asyncHandler, HttpError } from "../middleware/error.js";
import { waterSchema } from "../schemas/index.js";
import { normalizeDate } from "../lib/calc.js";

const router = Router();

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const dateStr = req.query.date as string | undefined;
    if (!dateStr) throw new HttpError(400, "date query param required");
    const date = normalizeDate(dateStr);
    const endOfDay = new Date(date);
    endOfDay.setUTCHours(23, 59, 59, 999);
    const logs = await prisma.waterLog.findMany({
      where: { date: { gte: date, lte: endOfDay } },
      orderBy: { loggedAt: "asc" },
    });
    const total = logs.reduce((acc, l) => acc + l.amountMl, 0);
    res.json({
      date: date.toISOString().slice(0, 10),
      logs,
      totalMl: total,
    });
  }),
);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const data = waterSchema.parse(req.body);
    const date = normalizeDate(data.date);
    const log = await prisma.waterLog.create({
      data: { date, amountMl: data.amountMl },
    });
    res.status(201).json(log);
  }),
);

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    await prisma.waterLog.delete({ where: { id } });
    res.status(204).end();
  }),
);

export default router;
