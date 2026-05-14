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
  return {
    id: meal.id,
    name: meal.name,
    isFavorite: meal.isFavorite,
    prepPortions: meal.prepPortions,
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
    const search = (req.query.search as string | undefined)?.trim();
    const meals = await prisma.meal.findMany({
      where: {
        ...(favorite ? { isFavorite: true } : {}),
        ...(search ? { name: { contains: search } } : {}),
      },
      include: mealInclude,
      orderBy: [{ isFavorite: "desc" }, { name: "asc" }],
    });
    res.json(meals.map(serializeMeal));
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
        prepPortions: data.prepPortions ?? 1,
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
          ...(data.prepPortions !== undefined ? { prepPortions: data.prepPortions } : {}),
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
