import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { asyncHandler, HttpError } from "../middleware/error.js";
import { mealSchema, mealUpdateSchema } from "../schemas/index.js";
import {
  bestPricePerGram,
  macrosForItem,
  sumMacros,
  scaleMacros,
  roundMacros,
} from "../lib/calc.js";

const router = Router();

function serializeMeal(meal: any) {
  const items = (meal.items ?? []) as any[];
  const totalMacros = sumMacros(
    items.map((it) =>
      macrosForItem(it.grams, {
        caloriesPer100g: it.product.caloriesPer100g,
        proteinPer100g: it.product.proteinPer100g,
        fatPer100g: it.product.fatPer100g,
        carbsPer100g: it.product.carbsPer100g,
      }),
    ),
  );
  let totalCost = 0;
  let costKnown = true;
  for (const it of items) {
    const pg = bestPricePerGram(it.product.prices ?? []);
    if (pg === null) {
      costKnown = false;
    } else {
      totalCost += pg * it.grams;
    }
  }
  const portions = meal.prepPortions || 1;
  const weightG = meal.preparedWeightG ?? items.reduce((sum, item) => sum + item.grams, 0);
  return {
    id: meal.id,
    name: meal.name,
    isFavorite: meal.isFavorite,
    toCook: meal.toCook,
    instructions: meal.instructions,
    rating: meal.rating,
    prepTimeMin: meal.prepTimeMin,
    prepPortions: meal.prepPortions,
    preparedWeightG: meal.preparedWeightG,
    weightG,
    createdAt: meal.createdAt,
    updatedAt: meal.updatedAt,
    items: items.map((it) => ({
      id: it.id,
      productId: it.productId,
      product: it.product,
      grams: it.grams,
    })),
    totals: {
      macros: roundMacros(totalMacros),
      cost: costKnown ? Math.round(totalCost * 100) / 100 : null,
    },
    perPortion: {
      macros: roundMacros(scaleMacros(totalMacros, 1 / portions)),
      cost: costKnown ? Math.round((totalCost / portions) * 100) / 100 : null,
    },
    per100g: weightG > 0 ? roundMacros(scaleMacros(totalMacros, 100 / weightG)) : null,
  };
}

const mealInclude = {
  items: {
    include: {
      product: {
        include: { prices: true },
      },
    },
  },
} as const;

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const favorite = req.query.favorite === "true";
    const toCook = req.query.toCook === "true";
    const search = (req.query.search as string | undefined)?.trim();
    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize ?? 24) || 24));
    const where = {
      ...(favorite ? { isFavorite: true } : {}),
      ...(toCook ? { toCook: true } : {}),
      ...(search ? { name: { contains: search } } : {}),
    };
    const [meals, total] = await prisma.$transaction([
      prisma.meal.findMany({
        where,
        include: mealInclude,
        orderBy: [{ isFavorite: "desc" }, { name: "asc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.meal.count({ where }),
    ]);
    res.json({ items: meals.map(serializeMeal), page, pageSize, total });
  }),
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const meal = await prisma.meal.findUnique({
      where: { id },
      include: mealInclude,
    });
    if (!meal) throw new HttpError(404, "Meal not found");
    res.json(serializeMeal(meal));
  }),
);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const data = mealSchema.parse(req.body);
    const meal = await prisma.meal.create({
      data: {
        name: data.name,
        isFavorite: data.isFavorite ?? false,
        toCook: data.toCook,
        instructions: data.instructions,
        rating: data.rating ?? null,
        prepTimeMin: data.prepTimeMin ?? null,
        prepPortions: data.prepPortions ?? 1,
        preparedWeightG: data.preparedWeightG,
        items: { create: data.items.map((it) => ({ productId: it.productId, grams: it.grams })) },
      },
      include: mealInclude,
    });
    res.status(201).json(serializeMeal(meal));
  }),
);

router.put(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const data = mealUpdateSchema.parse(req.body);
    const meal = await prisma.$transaction(async (tx) => {
      if (data.items) {
        await tx.mealItem.deleteMany({ where: { mealId: id } });
      }
      return tx.meal.update({
        where: { id },
        data: {
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.isFavorite !== undefined ? { isFavorite: data.isFavorite } : {}),
          toCook: data.toCook,
          instructions: data.instructions,
          ...(data.rating !== undefined ? { rating: data.rating } : {}),
          ...(data.prepTimeMin !== undefined ? { prepTimeMin: data.prepTimeMin } : {}),
          ...(data.prepPortions !== undefined ? { prepPortions: data.prepPortions } : {}),
          preparedWeightG: data.preparedWeightG,
          ...(data.items
            ? { items: { create: data.items.map((it) => ({ productId: it.productId, grams: it.grams })) } }
            : {}),
        },
        include: mealInclude,
      });
    });
    res.json(serializeMeal(meal));
  }),
);

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    await prisma.meal.delete({ where: { id } });
    res.status(204).end();
  }),
);

router.post(
  "/:id/favorite",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const current = await prisma.meal.findUnique({ where: { id } });
    if (!current) throw new HttpError(404, "Meal not found");
    const updated = await prisma.meal.update({
      where: { id },
      data: { isFavorite: !current.isFavorite },
    });
    res.json({ isFavorite: updated.isFavorite });
  }),
);

export default router;
