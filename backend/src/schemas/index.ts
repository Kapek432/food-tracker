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
  fiberPer100g: z.number().nonnegative().optional().nullable(),
  sugarsPer100g: z.number().nonnegative().optional().nullable(),
  saturatedFatPer100g: z.number().nonnegative().optional().nullable(),
  saltPer100g: z.number().nonnegative().optional().nullable(),
  allergens: z.string().max(500).optional().nullable(),
  barcode: z.string().trim().min(6).max(32).regex(/^\d+$/, "Kod EAN może zawierać tylko cyfry").optional().nullable(),
  isFavorite: z.boolean().optional(),
  tagIds: z.array(z.number().int().positive()).optional(),
});

export const productCreateSchema = productSchema.extend({
  initialPrice: z.object({
    storeName: z.string().trim().min(1).max(60),
    price: z.number().finite().positive(),
    weightG: z.number().finite().positive(),
  }).optional(),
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
  toCook: z.boolean().optional(),
  instructions: z.string().max(20_000).transform((value) => value.trim() ? value : null).nullable().optional(),
  rating: z.number().int().min(1).max(5).optional().nullable(),
  prepTimeMin: z.number().int().positive().max(1440).optional().nullable(),
  prepPortions: z.number().positive().min(0.01).optional(),
  preparedWeightG: z.number().finite().positive().nullable().optional(),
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
  /** Filtr po slocie źródłowym — kopiuje tylko wpisy z tych slotów. */
  mealLabels: z.array(z.string()).optional(),
  /** Filtr po konkretnych wpisach — nadpisuje `mealLabels`. */
  entryIds: z.array(z.number().int().positive()).optional(),
  /** Jeśli podany, wszystkie skopiowane wpisy trafiają do tego slotu (zamiast zachowywać oryginalny). */
  targetMealLabel: z.string().min(1).max(40).optional(),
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
  targetWeightKg: z.number().positive().optional().nullable(),
  targetWeeklyChangeKg: z.number().min(-2).max(2).optional().nullable(),
});

export const shoppingListCreateSchema = z.object({
  from: z.string(),
  to: z.string(),
  name: z.string().trim().min(1).max(120).optional().nullable(),
});

export const shoppingListPatchSchema = z.object({
  name: z.string().trim().min(1).max(120).optional().nullable(),
  status: z.enum(["DRAFT", "SHOPPING", "DONE"]).optional(),
});

export const shoppingItemCreateSchema = z
  .object({
    productId: z.number().int().positive().optional().nullable(),
    manualName: z.string().trim().min(1).max(120).optional().nullable(),
    quantity: z.number().positive(),
    unit: z.enum(["GRAM", "PIECE", "PACKAGE"]).default("GRAM"),
    packageGrams: z.number().positive().optional().nullable(),
    storeId: z.number().int().positive().optional().nullable(),
  })
  .refine((v) => Boolean(v.productId || v.manualName), {
    message: "Wybierz produkt lub podaj nazwę pozycji",
    path: ["manualName"],
  });

export const shoppingItemPatchSchema = z.object({
  quantity: z.number().positive().optional(),
  unit: z.enum(["GRAM", "PIECE", "PACKAGE"]).optional(),
  packageGrams: z.number().positive().optional().nullable(),
  storeId: z.number().int().positive().optional().nullable(),
  checked: z.boolean().optional(),
  manualName: z.string().trim().min(1).max(120).optional(),
});

export const pantryStockSchema = z.object({
  productId: z.number().int().positive(),
  quantityG: z.number().finite().nonnegative(),
  minimumG: z.number().finite().nonnegative().optional(),
  expiresOn: z.string().date().nullable().optional(),
});

export const pantryCompleteSchema = z.object({
  shoppingListId: z.number().int().positive(),
  checkedOnly: z.boolean().default(true),
});

const bodyMeasurementFieldsSchema = z.object({
    date: z.string(),
    weightKg: z.number().positive().optional().nullable(),
    waistCm: z.number().positive().optional().nullable(),
    chestCm: z.number().positive().optional().nullable(),
    hipsCm: z.number().positive().optional().nullable(),
    thighCm: z.number().positive().optional().nullable(),
    armCm: z.number().positive().optional().nullable(),
  });

export const bodyMeasurementSchema = bodyMeasurementFieldsSchema
  .refine(
    (v) => [v.weightKg, v.waistCm, v.chestCm, v.hipsCm, v.thighCm, v.armCm].some((x) => x != null),
    { message: "Podaj co najmniej jeden pomiar" },
  );

export const bodyMeasurementPatchSchema = bodyMeasurementFieldsSchema.partial().refine(
  (v) => Object.keys(v).length > 0,
  { message: "Podaj co najmniej jedno pole" },
);
