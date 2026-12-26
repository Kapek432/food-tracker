import { Router } from "express";
import type { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { asyncHandler, HttpError } from "../middleware/error.js";
import { dateRangeUTC, normalizeDate } from "../lib/calc.js";
import {
  shoppingItemCreateSchema,
  shoppingItemPatchSchema,
  shoppingListCreateSchema,
  shoppingListPatchSchema,
} from "../schemas/index.js";
import { calculatePurchase } from "../lib/shopping.js";

const router = Router();

interface BestPriceInfo {
  pricePerGram: number;
  storeId: number;
  storeName: string;
}

export interface GeneratedShoppingItem {
  product: { id: number; name: string; portions: { id: number; name: string; grams: number }[] };
  totalGrams: number;
  pantryGrams: number;
  toBuyGrams: number;
  suggestedPackage: { name: string; grams: number; count: number } | null;
  bestStore: { id: number; name: string } | null;
  pricePerGram: number | null;
  estCost: number | null;
}

function bestPriceWithStore(
  prices: { price: number; weightG: number; storeId: number; recordedAt: Date; store: { id: number; name: string } }[],
): BestPriceInfo | null {
  const latestByStore = new Map<number, (typeof prices)[number]>();
  for (const price of prices) {
    const current = latestByStore.get(price.storeId);
    if (!current || price.recordedAt.getTime() > current.recordedAt.getTime()) latestByStore.set(price.storeId, price);
  }
  let best: BestPriceInfo | null = null;
  for (const price of latestByStore.values()) {
    const pricePerGram = price.price / price.weightG;
    if (!best || pricePerGram < best.pricePerGram) {
      best = { pricePerGram, storeId: price.storeId, storeName: price.store.name };
    }
  }
  return best;
}

export async function generateShoppingItems(from: string, to: string): Promise<GeneratedShoppingItem[]> {
  const entries = await prisma.diaryEntry.findMany({
    where: { date: dateRangeUTC(from, to), pantryUsage: null },
    include: {
      meal: {
        include: {
          items: {
            include: {
              product: { include: { prices: { include: { store: true } }, portions: true, pantryStock: true } },
            },
          },
        },
      },
      items: {
        include: {
          product: { include: { prices: { include: { store: true } }, portions: true, pantryStock: true } },
        },
      },
    },
  });

  const aggregated = new Map<number, { product: any; totalGrams: number; beforeExpiry: number; bestPrice: BestPriceInfo | null }>();
  const add = (product: any, grams: number, date: Date) => {
    const current = aggregated.get(product.id) ?? { product, totalGrams: 0, beforeExpiry: 0, bestPrice: bestPriceWithStore(product.prices) };
    current.totalGrams += grams;
    const expiry = product.pantryStock?.expiresOn;
    if (!expiry || expiry >= date.toISOString().slice(0,10)) current.beforeExpiry += grams;
    aggregated.set(product.id, current);
  };
  for (const entry of entries) {
    if (entry.meal) {
      const factor = (entry.portions || 1) / (entry.meal.prepPortions || 1);
      for (const item of entry.meal.items) add(item.product, item.grams * factor, entry.date);
    }
    for (const item of entry.items) add(item.product, item.grams, entry.date);
  }

  return Array.from(aggregated.values())
    .map(({ product, totalGrams, beforeExpiry, bestPrice }) => {
      const roundedTotal = Math.round(totalGrams * 10) / 10;
      const stock = product.pantryStock;
      const available = Math.max(0, (stock?.quantityG ?? 0) - (stock?.minimumG ?? 0));
      const pantryGrams = stock?.expiresOn ? Math.min(available, beforeExpiry) : available;
      const { toBuyGrams, suggestedPackage } = calculatePurchase(roundedTotal, pantryGrams, product.portions);
      return {
        product: { id: product.id, name: product.name, portions: product.portions },
        totalGrams: roundedTotal,
        pantryGrams,
        toBuyGrams,
        suggestedPackage,
        bestStore: bestPrice ? { id: bestPrice.storeId, name: bestPrice.storeName } : null,
        pricePerGram: bestPrice ? Math.round(bestPrice.pricePerGram * 10000) / 10000 : null,
        estCost: bestPrice ? Math.round(bestPrice.pricePerGram * toBuyGrams * 100) / 100 : null,
      };
    })
    .filter((item) => item.toBuyGrams > 0)
    .sort((a, b) => (a.bestStore?.name ?? "ZZZ").localeCompare(b.bestStore?.name ?? "ZZZ") || a.product.name.localeCompare(b.product.name));
}

function previewResponse(from: string, to: string, items: GeneratedShoppingItem[]) {
  const byStore: Record<string, GeneratedShoppingItem[]> = {};
  let totalCost = 0;
  let costKnown = true;
  for (const item of items) {
    const key = item.bestStore?.name ?? "Bez ceny";
    (byStore[key] ??= []).push(item);
    if (item.estCost == null) costKnown = false;
    else totalCost += item.estCost;
  }
  return { from, to, items, byStore, totalCost: costKnown ? Math.round(totalCost * 100) / 100 : null };
}

const listInclude: Prisma.ShoppingListInclude = {
  items: {
    include: { product: { include: { portions: true, pantryStock: true } }, store: true },
    orderBy: [{ checked: "asc" }, { createdAt: "asc" }],
  },
};

router.get("/", asyncHandler(async (req, res) => {
  const from = req.query.from as string | undefined;
  const to = req.query.to as string | undefined;
  if (!from || !to) throw new HttpError(400, "from and to query params required");
  res.json(previewResponse(from, to, await generateShoppingItems(from, to)));
}));

router.get("/lists", asyncHandler(async (_req, res) => {
  res.json(await prisma.shoppingList.findMany({ include: listInclude, orderBy: { updatedAt: "desc" } }));
}));

router.post("/lists", asyncHandler(async (req, res) => {
  const data = shoppingListCreateSchema.parse(req.body);
  const generated = await generateShoppingItems(data.from, data.to);
  const list = await prisma.shoppingList.create({
    data: {
      name: data.name ?? null,
      fromDate: normalizeDate(data.from),
      toDate: normalizeDate(data.to),
      items: { create: generated.map((item) => ({
        productId: item.product.id,
        requiredGrams: item.totalGrams,
        quantity: item.suggestedPackage ? item.suggestedPackage.count : item.toBuyGrams,
        unit: item.suggestedPackage ? "PACKAGE" : "GRAM",
        packageGrams: item.suggestedPackage?.grams ?? null,
        storeId: item.bestStore?.id ?? null,
        estimatedCost: item.estCost,
        source: "PLAN",
      })) },
    },
    include: listInclude,
  });
  res.status(201).json(list);
}));

router.get("/lists/:id", asyncHandler(async (req, res) => {
  const list = await prisma.shoppingList.findUnique({ where: { id: Number(req.params.id) }, include: listInclude });
  if (!list) throw new HttpError(404, "Lista zakupów nie istnieje");
  res.json(list);
}));

router.patch("/lists/:id", asyncHandler(async (req, res) => {
  const data = shoppingListPatchSchema.parse(req.body);
  res.json(await prisma.shoppingList.update({ where: { id: Number(req.params.id) }, data, include: listInclude }));
}));

router.delete("/lists/:id", asyncHandler(async (req, res) => {
  await prisma.shoppingList.delete({ where: { id: Number(req.params.id) } });
  res.status(204).end();
}));

router.post("/lists/:id/regenerate", asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const current = await prisma.shoppingList.findUnique({ where: { id } });
  if (!current) throw new HttpError(404, "Lista zakupów nie istnieje");
  const generated = await generateShoppingItems(current.fromDate.toISOString().slice(0, 10), current.toDate.toISOString().slice(0, 10));
  const list = await prisma.$transaction(async (tx) => {
    await tx.shoppingListItem.deleteMany({ where: { shoppingListId: id, source: "PLAN" } });
    await tx.shoppingListItem.createMany({ data: generated.map((item) => ({
      shoppingListId: id,
      productId: item.product.id,
      requiredGrams: item.totalGrams,
      quantity: item.suggestedPackage ? item.suggestedPackage.count : item.toBuyGrams,
      unit: item.suggestedPackage ? "PACKAGE" : "GRAM",
      packageGrams: item.suggestedPackage?.grams ?? null,
      storeId: item.bestStore?.id ?? null,
      estimatedCost: item.estCost,
      source: "PLAN",
    })) });
    return tx.shoppingList.findUniqueOrThrow({ where: { id }, include: listInclude });
  });
  res.json(list);
}));

router.post("/lists/:id/items", asyncHandler(async (req, res) => {
  const data = shoppingItemCreateSchema.parse(req.body);
  const item = await prisma.shoppingListItem.create({
    data: {
      shoppingListId: Number(req.params.id),
      productId: data.productId ?? null,
      manualName: data.manualName ?? null,
      quantity: data.quantity,
      unit: data.unit,
      packageGrams: data.packageGrams ?? null,
      storeId: data.storeId ?? null,
      source: "MANUAL",
    },
    include: { product: { include: { portions: true, pantryStock: true } }, store: true },
  });
  res.status(201).json(item);
}));

router.patch("/items/:id", asyncHandler(async (req, res) => {
  const data = shoppingItemPatchSchema.parse(req.body);
  res.json(await prisma.shoppingListItem.update({
    where: { id: Number(req.params.id) },
    data,
    include: { product: { include: { portions: true, pantryStock: true } }, store: true },
  }));
}));

router.delete("/items/:id", asyncHandler(async (req, res) => {
  await prisma.shoppingListItem.delete({ where: { id: Number(req.params.id) } });
  res.status(204).end();
}));

router.delete("/lists/:id/checked", asyncHandler(async (req, res) => {
  const result = await prisma.shoppingListItem.deleteMany({ where: { shoppingListId: Number(req.params.id), checked: true } });
  res.json({ removed: result.count });
}));

export default router;
