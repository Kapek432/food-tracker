import axios from "axios";

export const api = axios.create({
  baseURL: "/api",
  headers: { "Content-Type": "application/json" },
});

export interface ApiError {
  error: string;
  issues?: { message: string; path: (string | number)[] }[];
}

export function getErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as ApiError | undefined;
    if (data?.issues?.length) {
      return data.issues.map((i) => i.message).join(", ");
    }
    if (data?.error) return data.error;
    return err.message;
  }
  return err instanceof Error ? err.message : "Nieznany błąd";
}

// ----- Types matching backend serialization -----

export interface Tag {
  id: number;
  name: string;
}
export interface Store {
  id: number;
  name: string;
}
export interface Portion {
  id: number;
  name: string;
  grams: number;
}
export interface ProductPrice {
  id: number;
  storeId: number;
  store: Store;
  price: number;
  weightG: number;
  recordedAt: string;
}
export interface Product {
  id: number;
  name: string;
  caloriesPer100g: number;
  proteinPer100g: number;
  fatPer100g: number;
  carbsPer100g: number;
  fiberPer100g: number | null;
  sugarsPer100g: number | null;
  saturatedFatPer100g: number | null;
  saltPer100g: number | null;
  allergens: string | null;
  barcode: string | null;
  isFavorite: boolean;
  tags: Tag[];
  portions: Portion[];
  prices: ProductPrice[];
  pricePerGram: number | null;
  pricePer100g: number | null;
}

export interface Macros {
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
}

export interface MealItem {
  id: number;
  productId: number;
  product: Product;
  grams: number;
}

export interface Meal {
  id: number;
  name: string;
  isFavorite: boolean;
  toCook: boolean;
  instructions: string | null;
  rating: number | null;
  prepTimeMin: number | null;
  prepPortions: number;
  preparedWeightG: number | null;
  weightG: number;
  items: MealItem[];
  totals: { macros: Macros; cost: number | null };
  perPortion: { macros: Macros; cost: number | null };
  per100g: Macros | null;
}

export interface DiaryEntry {
  stockUsed?: boolean;
  id: number;
  date: string;
  mealLabel: string | null;
  mealId: number | null;
  portions: number;
  meal: { id: number; name: string; prepPortions: number; ingredientNames?: string[] } | null;
  /** Składniki przeskalowane do tego wpisu (łączone duplikaty productId). */
  ingredientLines: { productId: number; grams: number }[];
  items: {
    id: number;
    productId: number;
    product: Pick<Product, "id" | "name" | "caloriesPer100g" | "proteinPer100g" | "fatPer100g" | "carbsPer100g">;
    grams: number;
  }[];
  totals: { macros: Macros; cost: number | null };
}

export interface DiaryDay {
  date: string;
  entries: DiaryEntry[];
  totals: { macros: Macros; cost: number | null };
}

export interface WaterDay {
  date: string;
  logs: { id: number; amountMl: number; loggedAt: string }[];
  totalMl: number;
}

export interface Profile {
  id: number;
  name: string | null;
  sex: "MALE" | "FEMALE" | null;
  birthDate: string | null;
  heightCm: number | null;
  weightKg: number | null;
  activityLevel: "SEDENTARY" | "LIGHT" | "MODERATE" | "ACTIVE" | "VERY_ACTIVE" | null;
  calorieGoal: number | null;
  proteinGoal: number | null;
  fatGoal: number | null;
  carbsGoal: number | null;
  mealsPerDay: number | null;
  waterGoalMl: number | null;
  budgetDaily: number | null;
  budgetWeekly: number | null;
  budgetMonthly: number | null;
  targetWeightKg: number | null;
  targetWeeklyChangeKg: number | null;
  bmr: number | null;
  tdee: number | null;
}

export interface StatsDay {
  date: string;
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
  cost: number | null;
  waterMl: number;
}

export interface StatsTotals {
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
  cost: number | null;
  waterMl: number;
}

export interface StatsSummary {
  range: "week" | "month" | "custom";
  from: string;
  to: string;
  days: StatsDay[];
  totals: StatsTotals;
  averages: StatsTotals;
}

export interface StatsCompareSide {
  from: string;
  to: string;
  totals: StatsTotals;
  averages: StatsTotals;
}

export interface StatsCompare {
  range: "week" | "month";
  current: StatsCompareSide;
  previous: StatsCompareSide;
  delta: {
    caloriesPct: number | null;
    proteinPct: number | null;
    fatPct: number | null;
    carbsPct: number | null;
    costPct: number | null;
    waterMlPct: number | null;
  };
}

export interface TopProductItem {
  product: { id: number; name: string };
  totalGrams: number;
  occurrences: number;
}
export interface TopMealItem {
  meal: { id: number; name: string };
  count: number;
  totalPortions: number;
}
export interface TopResponse<T> {
  range: "week" | "month";
  from: string;
  to: string;
  kind: "product" | "meal";
  items: T[];
}

export interface RankingItem {
  product: { id: number; name: string };
  metricValue: number;
  unit: string;
  proteinPer100g?: number;
  caloriesPer100g?: number;
  pricePerGram: number;
}

export interface BudgetBucket {
  spent: number;
  known: boolean;
  limit: number | null;
  pct: number | null;
  over: boolean;
  remaining: number | null;
}

export interface BudgetStatus {
  date: string;
  day: BudgetBucket;
  week: BudgetBucket & { from: string; to: string };
  month: BudgetBucket & { from: string; to: string };
}

export interface ShoppingItem {
  product: { id: number; name: string; portions?: Portion[] };
  totalGrams: number;
  pantryGrams: number;
  toBuyGrams: number;
  suggestedPackage: { name: string; grams: number; count: number } | null;
  bestStore: { id: number; name: string } | null;
  pricePerGram: number | null;
  estCost: number | null;
}

export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export type ShoppingListStatus = "DRAFT" | "SHOPPING" | "DONE";
export type ShoppingUnit = "GRAM" | "PIECE" | "PACKAGE";

export interface SavedShoppingItem {
  id: number;
  shoppingListId: number;
  productId: number | null;
  product: (Product & { pantryStock?: PantryStock | null }) | null;
  manualName: string | null;
  requiredGrams: number | null;
  quantity: number;
  unit: ShoppingUnit;
  packageGrams: number | null;
  storeId: number | null;
  store: Store | null;
  estimatedCost: number | null;
  source: "PLAN" | "MANUAL";
  checked: boolean;
}

export interface SavedShoppingList {
  id: number;
  name: string | null;
  fromDate: string;
  toDate: string;
  status: ShoppingListStatus;
  createdAt: string;
  updatedAt: string;
  items: SavedShoppingItem[];
}

export interface PantryStock {
  expiresOn: string | null;
  minimumG: number;
  id: number;
  productId: number;
  quantityG: number;
  updatedAt: string;
  product: Product;
}

export interface BodyMeasurement {
  id: number;
  profileId: number;
  date: string;
  weightKg: number | null;
  waistCm: number | null;
  chestCm: number | null;
  hipsCm: number | null;
  thighCm: number | null;
  armCm: number | null;
}

export interface MeasurementTrend {
  days: number;
  items: BodyMeasurement[];
  firstWeightKg: number | null;
  latestWeightKg: number | null;
  changeKg: number | null;
  average7Kg: number | null;
  average30Kg: number | null;
  targetWeightKg: number | null;
}

export interface NutrientSummary {
  from: string;
  to: string;
  totals: Record<"fiber" | "sugars" | "saturatedFat" | "salt", { value: number; complete: boolean }>;
}

export interface ShoppingList {
  from: string;
  to: string;
  items: ShoppingItem[];
  byStore: Record<string, ShoppingItem[]>;
  totalCost: number | null;
}

// ----- Endpoints -----

export const productsApi = {
  list: (params?: { search?: string; tagId?: number; favorite?: boolean; page?: number; pageSize?: number }) =>
    api.get<Paginated<Product>>("/products", { params }).then((r) => r.data),
  all: async (params?: { search?: string; tagId?: number; favorite?: boolean }) => {
    const first = await api.get<Paginated<Product>>("/products", { params: { ...params, page: 1, pageSize: 100 } }).then((r) => r.data);
    const items = [...first.items];
    for (let page = 2; items.length < first.total; page += 1) {
      const next = await api.get<Paginated<Product>>("/products", { params: { ...params, page, pageSize: 100 } }).then((r) => r.data);
      items.push(...next.items);
      if (!next.items.length) break;
    }
    return items;
  },
  get: (id: number) => api.get<Product>(`/products/${id}`).then((r) => r.data),
  create: (data: Partial<Product> & { tagIds?: number[]; initialPrice?: { storeName: string; price: number; weightG: number } }) =>
    api.post<Product>("/products", data).then((r) => r.data),
  update: (id: number, data: Partial<Product> & { tagIds?: number[] }) =>
    api.put<Product>(`/products/${id}`, data).then((r) => r.data),
  remove: (id: number) => api.delete(`/products/${id}`).then((r) => r.data),
  favorite: (id: number) => api.post<{ isFavorite: boolean }>(`/products/${id}/favorite`).then((r) => r.data),
  addPortion: (id: number, data: { name: string; grams: number }) =>
    api.post<Portion>(`/products/${id}/portions`, data).then((r) => r.data),
  removePortion: (id: number, portionId: number) =>
    api.delete(`/products/${id}/portions/${portionId}`).then((r) => r.data),
  addPrice: (id: number, data: { storeId: number; price: number; weightG: number }) =>
    api.post<ProductPrice>(`/products/${id}/prices`, data).then((r) => r.data),
  removePrice: (id: number, priceId: number) =>
    api.delete(`/products/${id}/prices/${priceId}`).then((r) => r.data),
  prices: (id: number) => api.get<ProductPrice[]>(`/products/${id}/prices`).then((r) => r.data),
  byBarcode: (barcode: string) => api.get<Product>(`/products/barcode/${barcode}`).then((r) => r.data),
};

/** Wynik wyszukiwania po nazwie (Open Food Facts → backend proxy). */
export interface OffSearchHit {
  code: string;
  name: string;
  caloriesPer100g: number;
  proteinPer100g: number;
  fatPer100g: number;
  carbsPer100g: number;
  sourceUrl: string;
}

export const openFoodFactsApi = {
  search: (q: string, limit = 15) =>
    api.get<{ results: OffSearchHit[] }>("/openfoodfacts/search", { params: { q, limit } }).then((r) => r.data),
  barcode: (barcode: string) => api.get<OffSearchHit & Partial<Product>>(`/openfoodfacts/barcode/${barcode}`).then((r) => r.data),
};

export const tagsApi = {
  list: () => api.get<Tag[]>("/tags").then((r) => r.data),
  create: (data: { name: string }) => api.post<Tag>("/tags", data).then((r) => r.data),
};

export const storesApi = {
  list: () => api.get<Store[]>("/stores").then((r) => r.data),
  create: (data: { name: string }) => api.post<Store>("/stores", data).then((r) => r.data),
};

export interface MealInput {
  name: string;
  isFavorite?: boolean;
  toCook?: boolean;
  instructions?: string | null;
  rating?: number | null;
  prepTimeMin?: number | null;
  prepPortions?: number;
  preparedWeightG?: number | null;
  items: { productId: number; grams: number }[];
}

export const mealsApi = {
  list: (params?: { search?: string; favorite?: boolean; toCook?: boolean; page?: number; pageSize?: number }) =>
    api.get<Paginated<Meal>>("/meals", { params }).then((r) => r.data),
  all: async (params?: { search?: string; favorite?: boolean }) => {
    const first = await api.get<Paginated<Meal>>("/meals", { params: { ...params, page: 1, pageSize: 100 } }).then((r) => r.data);
    const items = [...first.items];
    for (let page = 2; items.length < first.total; page += 1) {
      const next = await api.get<Paginated<Meal>>("/meals", { params: { ...params, page, pageSize: 100 } }).then((r) => r.data);
      items.push(...next.items);
      if (!next.items.length) break;
    }
    return items;
  },
  get: (id: number) => api.get<Meal>(`/meals/${id}`).then((r) => r.data),
  create: (data: MealInput) => api.post<Meal>("/meals", data).then((r) => r.data),
  update: (id: number, data: Partial<MealInput>) =>
    api.put<Meal>(`/meals/${id}`, data).then((r) => r.data),
  remove: (id: number) => api.delete(`/meals/${id}`).then((r) => r.data),
  favorite: (id: number) => api.post<{ isFavorite: boolean }>(`/meals/${id}/favorite`).then((r) => r.data),
};

export const diaryApi = {
  preferences:()=>api.get<Record<string,string>>("/diary/preferences").then(r=>r.data),
  recent: () => api.get<DiaryEntry[]>("/diary/recent").then(r=>r.data),
  stock: (id:number,use:boolean)=>api.put<DiaryEntry>("/diary/"+id+"/stock",{use}).then(r=>r.data),
  undoAdd:(ids:number[])=>api.post("/diary/undo-add",ids),
  plan: (entries:{date:string;mealLabel:string;mealId:number;portions:number}[])=>api.post<{ids:number[]}>("/diary/plan",entries).then(r=>r.data),
  get: (date: string) => api.get<DiaryDay>("/diary", { params: { date } }).then((r) => r.data),
  week: (start: string) => api.get<{ start: string; end: string; days: DiaryDay[] }>("/diary/week", { params: { start } }).then((r) => r.data),
  add: (data: { useStock?:boolean; date: string; mealLabel?: string | null; mealId?: number | null; portions?: number; items?: { productId: number; grams: number }[] }) =>
    api.post<DiaryEntry>("/diary", data).then((r) => r.data),
  update: (
    id: number,
    data: {
      date?: string;
      mealLabel?: string | null;
      mealId?: number | null;
      portions?: number;
      items?: { productId: number; grams: number }[];
    },
  ) => api.patch<DiaryEntry>(`/diary/${id}`, data).then((r) => r.data),
  remove: (id: number) => api.delete<DiaryEntry>(`/diary/${id}`).then((r) => r.data),
  copy: (data: {
    fromDate: string;
    toDate: string;
    mealLabels?: string[];
    entryIds?: number[];
    targetMealLabel?: string;
  }) =>
    api
      .post<{ copied: number; entries: DiaryEntry[] }>("/diary/copy", data)
      .then((r) => r.data),
};

export const waterApi = {
  get: (date: string) => api.get<WaterDay>("/water", { params: { date } }).then((r) => r.data),
  add: (data: { date: string; amountMl: number }) =>
    api.post("/water", data).then((r) => r.data),
  remove: (id: number) => api.delete(`/water/${id}`).then((r) => r.data),
};

export const profileApi = {
  get: () => api.get<Profile>("/profile").then((r) => r.data),
  update: (data: Partial<Omit<Profile, "id" | "bmr" | "tdee">>) =>
    api.put<Profile>("/profile", data).then((r) => r.data),
};

export interface InsightDay extends StatsDay {
  slots: Record<string,number>;
  products:number[];
  meals:string[];
  weight:number|null;
  minutes:number;
}
export const statsApi = {
  insights:()=>api.get<{days:InsightDay[];recipes:number;activeDays:number;uniqueMeals:number}>("/stats/insights").then(r=>r.data),
  activity: () => api.get<{ from: string; to: string; counts: Record<string, number> }>("/stats/activity").then(r => r.data),
  macros: (from: string, to: string) =>
    api
      .get<{ from: string; to: string; days: StatsDay[] }>("/stats/macros", { params: { from, to } })
      .then((r) => r.data),
  summary: (range: "week" | "month", date?: string) =>
    api.get<StatsSummary>("/stats/summary", { params: { range, date } }).then((r) => r.data),
  summaryBetween: (from: string, to: string) =>
    api.get<StatsSummary>("/stats/summary", { params: { range: "custom", from, to } }).then((r) => r.data),
  compare: (range: "week" | "month", date?: string) =>
    api.get<StatsCompare>("/stats/compare", { params: { range, date } }).then((r) => r.data),
  topProducts: (range: "week" | "month", date?: string, limit = 10) =>
    api
      .get<TopResponse<TopProductItem>>("/stats/top", { params: { range, date, kind: "product", limit } })
      .then((r) => r.data),
  topMeals: (range: "week" | "month", date?: string, limit = 10) =>
    api
      .get<TopResponse<TopMealItem>>("/stats/top", { params: { range, date, kind: "meal", limit } })
      .then((r) => r.data),
  rankings: (metric: "proteinCost" | "calorieCost", limit = 20) =>
    api
      .get<{ metric: string; items: RankingItem[] }>("/stats/rankings", { params: { metric, limit } })
      .then((r) => r.data),
  nutrients: (from: string, to: string) => api.get<NutrientSummary>("/stats/nutrients", { params: { from, to } }).then((r) => r.data),
};

export const budgetApi = {
  status: (date?: string) =>
    api.get<BudgetStatus>("/budget/status", { params: { date } }).then((r) => r.data),
};

export const shoppingApi = {
  get: (from: string, to: string) =>
    api.get<ShoppingList>("/shopping-list", { params: { from, to } }).then((r) => r.data),
  lists: () => api.get<SavedShoppingList[]>("/shopping-list/lists").then((r) => r.data),
  createList: (data: { from: string; to: string; name?: string | null }) =>
    api.post<SavedShoppingList>("/shopping-list/lists", data).then((r) => r.data),
  getList: (id: number) => api.get<SavedShoppingList>(`/shopping-list/lists/${id}`).then((r) => r.data),
  updateList: (id: number, data: { name?: string | null; status?: ShoppingListStatus }) =>
    api.patch<SavedShoppingList>(`/shopping-list/lists/${id}`, data).then((r) => r.data),
  removeList: (id: number) => api.delete(`/shopping-list/lists/${id}`).then((r) => r.data),
  regenerate: (id: number) => api.post<SavedShoppingList>(`/shopping-list/lists/${id}/regenerate`).then((r) => r.data),
  addItem: (id: number, data: { productId?: number | null; manualName?: string | null; quantity: number; unit: ShoppingUnit; packageGrams?: number | null; storeId?: number | null }) =>
    api.post<SavedShoppingItem>(`/shopping-list/lists/${id}/items`, data).then((r) => r.data),
  updateItem: (id: number, data: Partial<Pick<SavedShoppingItem, "quantity" | "unit" | "packageGrams" | "storeId" | "checked" | "manualName">>) =>
    api.patch<SavedShoppingItem>(`/shopping-list/items/${id}`, data).then((r) => r.data),
  removeItem: (id: number) => api.delete(`/shopping-list/items/${id}`).then((r) => r.data),
  clearChecked: (id: number) => api.delete<{ removed: number }>(`/shopping-list/lists/${id}/checked`).then((r) => r.data),
};

export const pantryApi = {
  list: () => api.get<PantryStock[]>("/pantry").then((r) => r.data),
  waste:()=>api.get<{id:number;name:string;grams:number;cost:number|null;createdAt:string}[]>("/pantry/waste").then(r=>r.data),
  discard:(productId:number,grams:number)=>api.post("/pantry/waste",{productId,grams}),
  set: (productId: number, quantityG: number, extra?:{expiresOn?:string|null; minimumG?:number}) => api.put<PantryStock>(`/pantry/${productId}`, { quantityG,...extra }).then((r) => r.data),
  remove: (productId: number) => api.delete(`/pantry/${productId}`).then((r) => r.data),
  completeShopping: (shoppingListId: number, checkedOnly = true) =>
    api.post<{ addedProducts: number; addedGrams: number }>("/pantry/complete-shopping", { shoppingListId, checkedOnly }).then((r) => r.data),
};

export const measurementsApi = {
  list: (params?: { from?: string; to?: string }) => api.get<BodyMeasurement[]>("/measurements", { params }).then((r) => r.data),
  trend: (days = 90) => api.get<MeasurementTrend>("/measurements/trend", { params: { days } }).then((r) => r.data),
  create: (data: { date: string; weightKg?: number | null; waistCm?: number | null; chestCm?: number | null; hipsCm?: number | null; thighCm?: number | null; armCm?: number | null }) =>
    api.post<BodyMeasurement>("/measurements", data).then((r) => r.data),
  update: (id: number, data: Partial<Omit<BodyMeasurement, "id" | "profileId">>) => api.patch<BodyMeasurement>(`/measurements/${id}`, data).then((r) => r.data),
  remove: (id: number) => api.delete(`/measurements/${id}`).then((r) => r.data),
};

export interface BackupPreview {
  schemaVersion: number;
  exportedAt: string;
  counts: Record<string, number>;
}

export const backupApi = {
  exportUrl: () => "/api/backup/export",
  preview: (backup: unknown) => api.post<BackupPreview>("/backup/import/preview", backup).then((r) => r.data),
  import: (backup: unknown) => api.post("/backup/import", { backup, confirm: true }).then((r) => r.data),
};

export interface RecognizedItem {
  name: string;
  estimatedGrams: number;
  confidence: number | null;
  suggestedMacros: {
    caloriesPer100g: number | null;
    proteinPer100g: number | null;
    fatPer100g: number | null;
    carbsPer100g: number | null;
  };
  match: { productId: number; productName: string; score: number } | null;
}

export interface RecognizeResponse {
  recognized: RecognizedItem[];
  rawText: string;
}

export type SuggestMealTaste = "sweet" | "salty" | "both" | "any";

export interface SuggestMealRequest {
  taste: SuggestMealTaste;
  ingredientHints?: string;
  notes?: string;
  previousFeedback?: string;
  previousSuggestion?: {
    name: string;
    description?: string;
    items: { name: string; grams: number }[];
  };
}

export interface SuggestMealItem {
  name: string;
  grams: number;
  /** true gdy fuzzy-match znalazł produkt w bazie */
  isFromDatabase: boolean;
  suggestedMacros: {
    caloriesPer100g: number | null;
    proteinPer100g: number | null;
    fatPer100g: number | null;
    carbsPer100g: number | null;
  };
  match: { productId: number; productName: string; score: number } | null;
}

export interface SuggestMealResponse {
  suggestionId: string;
  suggestion: {
    name: string;
    description: string;
    items: SuggestMealItem[];
  };
  rawText?: string;
}

export interface SuggestMealFeedbackRequest {
  suggestionId: string;
  rating: "up" | "down";
  comment?: string;
  request?: Record<string, unknown>;
  suggestion?: Record<string, unknown>;
}

export interface SuggestProductResponse {
  product: {
    name: string;
    confidence: number | null;
    suggestedPrice: { price: number | null; weightG: number | null; storeName: string | null };
    suggestedMacros: {
      caloriesPer100g: number | null;
      proteinPer100g: number | null;
      fatPer100g: number | null;
      carbsPer100g: number | null;
    };
    notes: string;
  };
  match: { productId: number; productName: string; score: number } | null;
}

export const aiApi = {
  recognize: (image: string, mimeType?: string) =>
    api
      .post<RecognizeResponse>("/ai/recognize", { image, mimeType }, { timeout: 60000 })
      .then((r) => r.data),
  suggestProduct: (body: { image?: string; mimeType?: string; description?: string }) =>
    api.post<SuggestProductResponse>("/ai/suggest-product", body, { timeout: 60000 }).then((r) => r.data),
  suggestMeal: (body: SuggestMealRequest) =>
    api.post<SuggestMealResponse>("/ai/suggest-meal", body, { timeout: 60000 }).then((r) => r.data),
  suggestMealFeedback: (body: SuggestMealFeedbackRequest) =>
    api.post<{ ok: boolean }>("/ai/suggest-meal/feedback", body).then((r) => r.data),
};

export const exportApi = {
  diaryCsvUrl: (from: string, to: string) =>
    `/api/export/diary.csv?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
  mealsCsvUrl: () => `/api/export/meals.csv`,
};

export interface ActivityInput {
  date: string;
  type: "GYM" | "RUN";
  durationSeconds: number;
  gymSplit?: "UPPER" | "LOWER" | null;
  distanceKm?: number | null;
}

export interface ActivityLog extends Omit<ActivityInput, "date"> {
  id: number;
  date: string;
  createdAt: string;
  updatedAt: string;
}

export const activitiesApi = {
  list: (date: string) => api.get<ActivityLog[]>("/activities", { params: { date } }).then((r) => r.data),
  create: (data: ActivityInput) => api.post<ActivityLog>("/activities", data).then((r) => r.data),
  update: (id: number, data: ActivityInput) => api.put<ActivityLog>(`/activities/${id}`, data).then((r) => r.data),
  remove: (id: number) => api.delete(`/activities/${id}`),
};
