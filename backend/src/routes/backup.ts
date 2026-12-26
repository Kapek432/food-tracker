import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { asyncHandler, HttpError } from "../middleware/error.js";

const router = Router();
const SCHEMA_VERSION = 1;

async function createBackup() {
  const [profile, tags, stores, products, meals, diaryEntries, waterLogs, feedback, shoppingLists, pantryStocks, bodyMeasurements, activityLogs, wasteLogs] =
    await prisma.$transaction([
      prisma.userProfile.findMany(),
      prisma.tag.findMany(),
      prisma.store.findMany(),
      prisma.product.findMany({ include: { tags: true, portions: true, prices: true } }),
      prisma.meal.findMany({ include: { items: true } }),
      prisma.diaryEntry.findMany({ include: { items: true } }),
      prisma.waterLog.findMany(),
      prisma.aiMealSuggestionFeedback.findMany(),
      prisma.shoppingList.findMany({ include: { items: true } }),
      prisma.pantryStock.findMany(),
      prisma.bodyMeasurement.findMany(),
      prisma.activityLog.findMany(),
      prisma.wasteLog.findMany(),
    ]);
  return {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      profile,
      tags,
      stores,
      products: products.map(({ tags: productTags, portions, prices, ...product }) => ({
        ...product,
        tagIds: productTags.map((tag) => tag.id),
        portions,
        prices,
      })),
      meals,
      diaryEntries,
      waterLogs,
      feedback,
      shoppingLists,
      pantryStocks,
      bodyMeasurements,
      activityLogs,
      wasteLogs,
    },
  };
}

const backupSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  exportedAt: z.string(),
  data: z.object({
    profile: z.array(z.record(z.unknown())),
    tags: z.array(z.record(z.unknown())),
    stores: z.array(z.record(z.unknown())),
    products: z.array(z.record(z.unknown())),
    meals: z.array(z.record(z.unknown())),
    diaryEntries: z.array(z.record(z.unknown())),
    waterLogs: z.array(z.record(z.unknown())),
    feedback: z.array(z.record(z.unknown())),
    shoppingLists: z.array(z.record(z.unknown())),
    pantryStocks: z.array(z.record(z.unknown())),
    bodyMeasurements: z.array(z.record(z.unknown())),
    wasteLogs: z.array(z.record(z.unknown())).default([]),
    activityLogs: z.array(z.record(z.unknown())).default([]),
  }),
});

function summary(backup: z.infer<typeof backupSchema>) {
  const data = backup.data;
  return {
    schemaVersion: backup.schemaVersion,
    exportedAt: backup.exportedAt,
    counts: {
      profiles: data.profile.length,
      products: data.products.length,
      meals: data.meals.length,
      diaryEntries: data.diaryEntries.length,
      waterLogs: data.waterLogs.length,
      shoppingLists: data.shoppingLists.length,
      pantryStocks: data.pantryStocks.length,
      bodyMeasurements: data.bodyMeasurements.length,
      wasteLogs: data.wasteLogs.length,
      activityLogs: data.activityLogs.length,
    },
  };
}

router.get("/export", asyncHandler(async (_req, res) => {
  res.setHeader("Content-Disposition", `attachment; filename=food-app-backup-${new Date().toISOString().slice(0, 10)}.json`);
  res.json(await createBackup());
}));

router.post("/import/preview", asyncHandler(async (req, res) => {
  const backup = backupSchema.parse(req.body);
  res.json(summary(backup));
}));

router.post("/import", asyncHandler(async (req, res) => {
  const body = z.object({ backup: backupSchema, confirm: z.literal(true) }).parse(req.body);
  const data = body.backup.data as any;
  try {
    await prisma.$transaction(async (tx) => {
      await tx.shoppingListItem.deleteMany();
      await tx.shoppingList.deleteMany();
      await tx.wasteLog.deleteMany();
      await tx.pantryStock.deleteMany();
      await tx.bodyMeasurement.deleteMany();
      await tx.aiMealSuggestionFeedback.deleteMany();
      await tx.waterLog.deleteMany();
      await tx.activityLog.deleteMany();
      await tx.diaryItem.deleteMany();
      await tx.diaryEntry.deleteMany();
      await tx.mealItem.deleteMany();
      await tx.meal.deleteMany();
      await tx.productPrice.deleteMany();
      await tx.portion.deleteMany();
      await tx.product.deleteMany();
      await tx.tag.deleteMany();
      await tx.store.deleteMany();
      await tx.userProfile.deleteMany();

      if (data.profile.length) await tx.userProfile.createMany({ data: data.profile });
      if (data.tags.length) await tx.tag.createMany({ data: data.tags });
      if (data.stores.length) await tx.store.createMany({ data: data.stores });
      for (const raw of data.products) {
        const { tagIds = [], portions = [], prices = [], ...product } = raw;
        await tx.product.create({ data: { ...product, tags: { connect: tagIds.map((id: number) => ({ id })) } } });
        if (portions.length) await tx.portion.createMany({ data: portions });
        if (prices.length) await tx.productPrice.createMany({ data: prices });
      }
      for (const raw of data.meals) {
        const { items = [], ...meal } = raw;
        await tx.meal.create({ data: meal });
        if (items.length) await tx.mealItem.createMany({ data: items });
      }
      for (const raw of data.diaryEntries) {
        const { items = [], ...entry } = raw;
        await tx.diaryEntry.create({ data: entry });
        if (items.length) await tx.diaryItem.createMany({ data: items });
      }
      if (data.activityLogs.length) await tx.activityLog.createMany({ data: data.activityLogs });
      if (data.waterLogs.length) await tx.waterLog.createMany({ data: data.waterLogs });
      if (data.feedback.length) await tx.aiMealSuggestionFeedback.createMany({ data: data.feedback });
      for (const raw of data.shoppingLists) {
        const { items = [], ...list } = raw;
        await tx.shoppingList.create({ data: list });
        if (items.length) await tx.shoppingListItem.createMany({ data: items });
      }
      if (data.wasteLogs.length) await tx.wasteLog.createMany({ data: data.wasteLogs });
      if (data.pantryStocks.length) await tx.pantryStock.createMany({ data: data.pantryStocks });
      if (data.bodyMeasurements.length) await tx.bodyMeasurement.createMany({ data: data.bodyMeasurements });
    }, { timeout: 30_000 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Import failed";
    throw new HttpError(422, `Nie udało się zaimportować backupu: ${message}`);
  }
  res.json({ imported: true, ...summary(body.backup) });
}));

export default router;
