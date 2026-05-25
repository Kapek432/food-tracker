import { z } from "zod";

export const SexEnum = z.enum(["MALE", "FEMALE"]);
export const ActivityEnum = z.enum([
  "SEDENTARY",
  "LIGHT",
  "MODERATE",
  "ACTIVE",
  "VERY_ACTIVE",
]);

export const productSchema = z.object({
  name: z.string().min(1).max(120),
  caloriesPer100g: z.number().nonnegative(),
  proteinPer100g: z.number().nonnegative(),
  fatPer100g: z.number().nonnegative(),
  carbsPer100g: z.number().nonnegative(),
  isFavorite: z.boolean().optional(),
  tagIds: z.array(z.number().int().positive()).optional(),
});

export const portionSchema = z.object({
  name: z.string().min(1).max(80),
  grams: z.number().positive(),
});

export const priceSchema = z.object({
  storeId: z.number().int().positive(),
  price: z.number().positive(),
  weightG: z.number().positive(),
  recordedAt: z.string().datetime().optional(),
});

export const tagSchema = z.object({
  name: z.string().min(1).max(60),
});

export const storeSchema = z.object({
  name: z.string().min(1).max(60),
});

export const mealItemInputSchema = z.object({
  productId: z.number().int().positive(),
  grams: z.number().positive(),
});

export const mealSchema = z.object({
  name: z.string().min(1).max(120),
  isFavorite: z.boolean().optional(),
  prepPortions: z.number().positive().min(0.01).optional(),
  items: z.array(mealItemInputSchema).min(1),
});

export const mealUpdateSchema = mealSchema.partial();

export const diaryEntrySchema = z
  .object({
    date: z.string(),
    mealLabel: z.string().min(1).max(40).optional().nullable(),
    mealId: z.number().int().positive().optional().nullable(),
    portions: z.number().positive().optional(),
    items: z.array(mealItemInputSchema).optional(),
  })
  .refine((v) => v.mealId !== undefined && v.mealId !== null ? true : (v.items && v.items.length > 0), {
    message: "Either mealId or non-empty items is required",
    path: ["items"],
  });

export const waterSchema = z.object({
  date: z.string(),
  amountMl: z.number(),
});

export const diaryCopySchema = z.object({
  fromDate: z.string(),
  toDate: z.string(),
  mealLabels: z.array(z.string()).optional(),
});

/** PATCH /diary/:id — przesunięcie slotu, zmiana porcji posiłku z bazy lub zastąpienie wpisu ad-hoc listą produktów. */
export const diaryEntryPatchSchema = z
  .object({
    date: z.string().optional(),
    mealLabel: z.string().min(1).max(40).optional().nullable(),
    mealId: z.number().int().positive().optional().nullable(),
    portions: z.number().positive().optional(),
    items: z.array(mealItemInputSchema).min(1).optional(),
  })
  .refine(
    (d) =>
      d.date !== undefined ||
      d.mealLabel !== undefined ||
      d.mealId !== undefined ||
      d.portions !== undefined ||
      d.items !== undefined,
    { message: "Provide at least one field to update" },
  );

export const profileSchema = z.object({
  name: z.string().max(80).optional().nullable(),
  sex: SexEnum.optional().nullable(),
  birthDate: z.string().optional().nullable(),
  heightCm: z.number().positive().optional().nullable(),
  weightKg: z.number().positive().optional().nullable(),
  activityLevel: ActivityEnum.optional().nullable(),
  calorieGoal: z.number().nonnegative().optional().nullable(),
  proteinGoal: z.number().nonnegative().optional().nullable(),
  fatGoal: z.number().nonnegative().optional().nullable(),
  carbsGoal: z.number().nonnegative().optional().nullable(),
  mealsPerDay: z.number().int().positive().optional().nullable(),
  waterGoalMl: z.number().nonnegative().optional().nullable(),
  budgetDaily: z.number().nonnegative().optional().nullable(),
  budgetWeekly: z.number().nonnegative().optional().nullable(),
  budgetMonthly: z.number().nonnegative().optional().nullable(),
});
