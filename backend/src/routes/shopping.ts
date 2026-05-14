import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { asyncHandler, HttpError } from "../middleware/error.js";
import { dateRangeUTC } from "../lib/calc.js";

const router = Router();

interface BestPriceInfo {
  pricePerGram: number;
  storeId: number;
  storeName: string;
}

function bestPriceWithStore(
  prices: { price: number; weightG: number; storeId: number; recordedAt: Date; store: { id: number; name: string } }[],
): BestPriceInfo | null {
  if (prices.length === 0) return null;
  // Latest per store
  const latestByStore = new Map<number, (typeof prices)[number]>();
  for (const p of prices) {
    const cur = latestByStore.get(p.storeId);
    if (!cur || p.recordedAt.getTime() > cur.recordedAt.getTime()) {
      latestByStore.set(p.storeId, p);
    }
  }
  let best: BestPriceInfo | null = null;
  for (const p of latestByStore.values()) {
    const pg = p.price / p.weightG;
    if (!best || pg < best.pricePerGram) {
      best = { pricePerGram: pg, storeId: p.storeId, storeName: p.store.name };
    }
  }
  return best;
}

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const from = req.query.from as string | undefined;
    const to = req.query.to as string | undefined;
    if (!from || !to) throw new HttpError(400, "from and to query params required");
    const range = dateRangeUTC(from, to);

    const entries = await prisma.diaryEntry.findMany({
      where: { date: range },
      include: {
        meal: {
          include: {
            items: {
              include: {
                product: { include: { prices: { include: { store: true } } } },
              },
            },
          },
        },
        items: {
          include: {
            product: { include: { prices: { include: { store: true } } } },
          },
        },
      },
    });

    interface Aggregate {
      product: { id: number; name: string };
      totalGrams: number;
      bestPrice: BestPriceInfo | null;
    }

    const aggregated = new Map<number, Aggregate>();

    const add = (
      productId: number,
      name: string,
      grams: number,
      prices: (typeof entries)[number]["items"][number]["product"]["prices"],
    ) => {
      const cur = aggregated.get(productId);
      const best = bestPriceWithStore(prices);
      if (cur) {
        cur.totalGrams += grams;
        if (!cur.bestPrice && best) cur.bestPrice = best;
      } else {
        aggregated.set(productId, {
          product: { id: productId, name },
          totalGrams: grams,
          bestPrice: best,
        });
      }
    };

    for (const entry of entries) {
      if (entry.meal) {
        const portions = entry.meal.prepPortions || 1;
        const factor = (entry.portions || 1) / portions;
        for (const it of entry.meal.items) {
          add(it.product.id, it.product.name, it.grams * factor, it.product.prices);
        }
      }
      for (const it of entry.items) {
        add(it.product.id, it.product.name, it.grams, it.product.prices);
      }
    }

    const items = Array.from(aggregated.values()).map((a) => {
      const estCost = a.bestPrice
        ? Math.round(a.bestPrice.pricePerGram * a.totalGrams * 100) / 100
        : null;
      return {
        product: a.product,
        totalGrams: Math.round(a.totalGrams),
        bestStore: a.bestPrice
          ? { id: a.bestPrice.storeId, name: a.bestPrice.storeName }
          : null,
        pricePerGram: a.bestPrice
          ? Math.round(a.bestPrice.pricePerGram * 10000) / 10000
          : null,
        estCost,
      };
    });

    items.sort((a, b) => {
      const sa = a.bestStore?.name ?? "ZZZ-brak";
      const sb = b.bestStore?.name ?? "ZZZ-brak";
      if (sa !== sb) return sa.localeCompare(sb);
      return a.product.name.localeCompare(b.product.name);
    });

    const byStore: Record<string, typeof items> = {};
    for (const it of items) {
      const key = it.bestStore?.name ?? "Bez ceny";
      if (!byStore[key]) byStore[key] = [];
      byStore[key].push(it);
    }

    let totalCost = 0;
    let costKnown = true;
    for (const it of items) {
      if (it.estCost === null) costKnown = false;
      else totalCost += it.estCost;
    }

    res.json({
      from,
      to,
      items,
      byStore,
      totalCost: costKnown ? Math.round(totalCost * 100) / 100 : null,
    });
  }),
);

export default router;
