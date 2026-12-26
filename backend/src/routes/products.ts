import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { asyncHandler, HttpError } from "../middleware/error.js";
import { portionSchema, priceSchema, productSchema, productCreateSchema } from "../schemas/index.js";
import { bestPricePerGram } from "../lib/calc.js";

const router = Router();

function serializeProduct(p: any) {
  const prices = (p.prices ?? []) as { price: number; weightG: number; storeId: number; recordedAt: Date }[];
  const pricePerGram = bestPricePerGram(prices);
  return {
    ...p,
    pricePerGram,
    pricePer100g: pricePerGram !== null ? Math.round(pricePerGram * 100 * 100) / 100 : null,
  };
}

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const search = (req.query.search as string | undefined)?.trim();
    const tagId = req.query.tagId ? Number(req.query.tagId) : undefined;
    const favorite = req.query.favorite === "true";
    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize ?? 24) || 24));

    const where = {
      ...(search ? { name: { contains: search } } : {}),
      ...(tagId ? { tags: { some: { id: tagId } } } : {}),
      ...(favorite ? { isFavorite: true } : {}),
    };

    const [products, total] = await prisma.$transaction([
      prisma.product.findMany({
        where,
        include: {
          tags: true,
          portions: true,
          prices: { include: { store: true }, orderBy: { recordedAt: "desc" } },
        },
        orderBy: { name: "asc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.product.count({ where }),
    ]);
    res.json({ items: products.map(serializeProduct), page, pageSize, total });
  }),
);

router.get(
  "/barcode/:barcode",
  asyncHandler(async (req, res) => {
    const barcode = req.params.barcode.trim();
    if (!/^\d{6,32}$/.test(barcode)) throw new HttpError(400, "Nieprawidłowy kod EAN");
    const product = await prisma.product.findUnique({
      where: { barcode },
      include: {
        tags: true,
        portions: true,
        prices: { include: { store: true }, orderBy: { recordedAt: "desc" } },
      },
    });
    if (!product) throw new HttpError(404, "Product not found");
    res.json(serializeProduct(product));
  }),
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const product = await prisma.product.findUnique({
      where: { id },
      include: {
        tags: true,
        portions: true,
        prices: { include: { store: true }, orderBy: { recordedAt: "desc" } },
      },
    });
    if (!product) throw new HttpError(404, "Product not found");
    res.json(serializeProduct(product));
  }),
);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const data = productCreateSchema.parse(req.body);
    const product = await prisma.product.create({
      data: {
        name: data.name,
        caloriesPer100g: data.caloriesPer100g,
        proteinPer100g: data.proteinPer100g,
        fatPer100g: data.fatPer100g,
        carbsPer100g: data.carbsPer100g,
        fiberPer100g: data.fiberPer100g ?? null,
        sugarsPer100g: data.sugarsPer100g ?? null,
        saturatedFatPer100g: data.saturatedFatPer100g ?? null,
        saltPer100g: data.saltPer100g ?? null,
        allergens: data.allergens?.trim() || null,
        barcode: data.barcode?.trim() || null,
        isFavorite: data.isFavorite ?? false,
        ...(data.initialPrice ? {
          prices: { create: {
            price: data.initialPrice.price,
            weightG: data.initialPrice.weightG,
            store: { connectOrCreate: {
              where: { name: data.initialPrice.storeName },
              create: { name: data.initialPrice.storeName },
            } },
          } },
        } : {}),
        ...(data.tagIds
          ? { tags: { connect: data.tagIds.map((id) => ({ id })) } }
          : {}),
      },
      include: { tags: true, portions: true, prices: { include: { store: true } } },
    });
    res.status(201).json(serializeProduct(product));
  }),
);

router.put(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const data = productSchema.partial().parse(req.body);
    const product = await prisma.product.update({
      where: { id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.caloriesPer100g !== undefined ? { caloriesPer100g: data.caloriesPer100g } : {}),
        ...(data.proteinPer100g !== undefined ? { proteinPer100g: data.proteinPer100g } : {}),
        ...(data.fatPer100g !== undefined ? { fatPer100g: data.fatPer100g } : {}),
        ...(data.carbsPer100g !== undefined ? { carbsPer100g: data.carbsPer100g } : {}),
        ...(data.fiberPer100g !== undefined ? { fiberPer100g: data.fiberPer100g } : {}),
        ...(data.sugarsPer100g !== undefined ? { sugarsPer100g: data.sugarsPer100g } : {}),
        ...(data.saturatedFatPer100g !== undefined ? { saturatedFatPer100g: data.saturatedFatPer100g } : {}),
        ...(data.saltPer100g !== undefined ? { saltPer100g: data.saltPer100g } : {}),
        ...(data.allergens !== undefined ? { allergens: data.allergens?.trim() || null } : {}),
        ...(data.barcode !== undefined ? { barcode: data.barcode?.trim() || null } : {}),
        ...(data.isFavorite !== undefined ? { isFavorite: data.isFavorite } : {}),
        ...(data.tagIds !== undefined
          ? { tags: { set: data.tagIds.map((id) => ({ id })) } }
          : {}),
      },
      include: { tags: true, portions: true, prices: { include: { store: true }, orderBy: { recordedAt: "desc" } } },
    });
    res.json(serializeProduct(product));
  }),
);

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    await prisma.product.delete({ where: { id } });
    res.status(204).end();
  }),
);

router.post(
  "/:id/favorite",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const current = await prisma.product.findUnique({ where: { id } });
    if (!current) throw new HttpError(404, "Product not found");
    const updated = await prisma.product.update({
      where: { id },
      data: { isFavorite: !current.isFavorite },
    });
    res.json({ isFavorite: updated.isFavorite });
  }),
);

// Portions
router.post(
  "/:id/portions",
  asyncHandler(async (req, res) => {
    const productId = Number(req.params.id);
    const data = portionSchema.parse(req.body);
    const portion = await prisma.portion.create({
      data: { ...data, productId },
    });
    res.status(201).json(portion);
  }),
);

router.delete(
  "/:id/portions/:portionId",
  asyncHandler(async (req, res) => {
    const portionId = Number(req.params.portionId);
    await prisma.portion.delete({ where: { id: portionId } });
    res.status(204).end();
  }),
);

// Prices
router.get(
  "/:id/prices",
  asyncHandler(async (req, res) => {
    const productId = Number(req.params.id);
    const prices = await prisma.productPrice.findMany({
      where: { productId },
      include: { store: true },
      orderBy: { recordedAt: "desc" },
    });
    res.json(prices);
  }),
);

router.post(
  "/:id/prices",
  asyncHandler(async (req, res) => {
    const productId = Number(req.params.id);
    const data = priceSchema.parse(req.body);
    const price = await prisma.productPrice.create({
      data: {
        productId,
        storeId: data.storeId,
        price: data.price,
        weightG: data.weightG,
        ...(data.recordedAt ? { recordedAt: new Date(data.recordedAt) } : {}),
      },
      include: { store: true },
    });
    res.status(201).json(price);
  }),
);

router.delete(
  "/:id/prices/:priceId",
  asyncHandler(async (req, res) => {
    const priceId = Number(req.params.priceId);
    await prisma.productPrice.delete({ where: { id: priceId } });
    res.status(204).end();
  }),
);

export default router;
