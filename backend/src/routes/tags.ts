import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { asyncHandler } from "../middleware/error.js";
import { tagSchema } from "../schemas/index.js";

const router = Router();

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    const tags = await prisma.tag.findMany({ orderBy: { name: "asc" } });
    res.json(tags);
  }),
);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const data = tagSchema.parse(req.body);
    const tag = await prisma.tag.upsert({
      where: { name: data.name },
      create: { name: data.name },
      update: {},
    });
    res.status(201).json(tag);
  }),
);

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    await prisma.tag.delete({ where: { id } });
    res.status(204).end();
  }),
);

export default router;
