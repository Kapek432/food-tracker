import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { asyncHandler } from "../middleware/error.js";
import { storeSchema } from "../schemas/index.js";

const router = Router();

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    const stores = await prisma.store.findMany({ orderBy: { name: "asc" } });
    res.json(stores);
  }),
);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const data = storeSchema.parse(req.body);
    const store = await prisma.store.upsert({
      where: { name: data.name },
      create: { name: data.name },
      update: {},
    });
    res.status(201).json(store);
  }),
);

export default router;
