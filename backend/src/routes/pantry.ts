import { z } from "zod";
import { bestPricePerGram } from "../lib/calc.js";
import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { asyncHandler, HttpError } from "../middleware/error.js";
import { pantryCompleteSchema, pantryStockSchema } from "../schemas/index.js";

const router = Router();

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    const stocks = await prisma.pantryStock.findMany({
      include: { product: { include: { portions: true } } },
      orderBy: { product: { name: "asc" } },
    });
    res.json(stocks);
  }),
);

router.get(
  "/waste",
  asyncHandler(async (_req, res) => {
    res.json(await prisma.wasteLog.findMany({ orderBy: { createdAt: "desc" } }));
  }),
);

router.post(
  "/waste",
  asyncHandler(async (req, res) => {
    const { productId, grams } = z
      .object({ productId: z.number().int().positive(), grams: z.number().finite().positive() })
      .parse(req.body);
    const waste = await prisma.$transaction(async (tx) => {
      const changed = await tx.pantryStock.updateMany({
        where: { productId, quantityG: { gte: grams } },
        data: { quantityG: { decrement: grams } },
      });
      if (!changed.count) throw new HttpError(409, "Za mało produktu w spiżarni");
      const product = await tx.product.findUniqueOrThrow({ where: { id: productId }, include: { prices: true } });
      const price = bestPricePerGram(product.prices);
      return tx.wasteLog.create({ data: { name: product.name, grams, cost: price === null ? null : price * grams } });
    });
    res.status(201).json(waste);
  }),
);

router.put(
  "/:productId",
  asyncHandler(async (req, res) => {
    const data = pantryStockSchema.parse({ ...req.body, productId: Number(req.params.productId) });
    const stock = await prisma.pantryStock.upsert({
      where: { productId: data.productId },
      create: data,
      update: { quantityG: data.quantityG, minimumG: data.minimumG, expiresOn: data.expiresOn },
      include: { product: { include: { portions: true } } },
    });
    res.json(stock);
  }),
);

router.delete(
  "/:productId",
  asyncHandler(async (req, res) => {
    await prisma.pantryStock.deleteMany({ where: { productId: Number(req.params.productId) } });
    res.status(204).end();
  }),
);

router.post(
  "/complete-shopping",
  asyncHandler(async (req, res) => {
    const data = pantryCompleteSchema.parse(req.body);
    const list = await prisma.shoppingList.findUnique({
      where: { id: data.shoppingListId },
      include: { items: true },
    });
    if (!list) throw new HttpError(404, "Lista zakupów nie istnieje");
    const items = list.items.filter((item) => item.productId && (!data.checkedOnly || item.checked));
    const increments = new Map<number, number>();
    for (const item of items) {
      if (!item.productId) continue;
      const grams = item.unit === "GRAM" ? item.quantity : item.packageGrams ? item.quantity * item.packageGrams : 0;
      if (grams > 0) increments.set(item.productId, (increments.get(item.productId) ?? 0) + grams);
    }
    await prisma.$transaction(async (tx) => {
      const finished = await tx.shoppingList.updateMany({
        where: { id: list.id, status: { not: "DONE" } },
        data: { status: "DONE" },
      });
      if (!finished.count) throw new HttpError(409, "Zakupy zostały już zakończone");
      for (const [productId, quantityG] of increments) {
        await tx.pantryStock.upsert({
          where: { productId },
          create: { productId, quantityG },
          update: { quantityG: { increment: quantityG } },
        });
      }
    });
    res.json({
      addedProducts: increments.size,
      addedGrams: Array.from(increments.values()).reduce((a, b) => a + b, 0),
    });
  }),
);

export default router;
