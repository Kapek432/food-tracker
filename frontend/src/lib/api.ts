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
  prepPortions: number;
  items: MealItem[];
  totals: { macros: Macros; cost: number | null };
  perPortion: { macros: Macros; cost: number | null };
}

export interface DiaryEntry {
  id: number;
  date: string;
  mealLabel: string | null;
  mealId: number | null;
  portions: number;
  meal: { id: number; name: string; prepPortions: number } | null;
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
  range: "week" | "month";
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
  product: { id: number; name: string };
  totalGrams: number;
  bestStore: { id: number; name: string } | null;
  pricePerGram: number | null;
  estCost: number | null;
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
  list: (params?: { search?: string; tagId?: number; favorite?: boolean }) =>
    api.get<Product[]>("/products", { params }).then((r) => r.data),
  get: (id: number) => api.get<Product>(`/products/${id}`).then((r) => r.data),
  create: (data: Partial<Product> & { tagIds?: number[] }) =>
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
  prepPortions?: number;
  items: { productId: number; grams: number }[];
}

export const mealsApi = {
  list: (params?: { search?: string; favorite?: boolean }) =>
    api.get<Meal[]>("/meals", { params }).then((r) => r.data),
  get: (id: number) => api.get<Meal>(`/meals/${id}`).then((r) => r.data),
  create: (data: MealInput) => api.post<Meal>("/meals", data).then((r) => r.data),
  update: (id: number, data: Partial<MealInput>) =>
    api.put<Meal>(`/meals/${id}`, data).then((r) => r.data),
  remove: (id: number) => api.delete(`/meals/${id}`).then((r) => r.data),
  favorite: (id: number) => api.post<{ isFavorite: boolean }>(`/meals/${id}/favorite`).then((r) => r.data),
};

export const diaryApi = {
  get: (date: string) => api.get<DiaryDay>("/diary", { params: { date } }).then((r) => r.data),
  add: (data: { date: string; mealLabel?: string | null; mealId?: number | null; portions?: number; items?: { productId: number; grams: number }[] }) =>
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
  remove: (id: number) => api.delete(`/diary/${id}`).then((r) => r.data),
  copy: (data: { fromDate: string; toDate: string; mealLabels?: string[] }) =>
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

export const statsApi = {
  macros: (from: string, to: string) =>
    api
      .get<{ from: string; to: string; days: StatsDay[] }>("/stats/macros", { params: { from, to } })
      .then((r) => r.data),
  summary: (range: "week" | "month", date?: string) =>
    api.get<StatsSummary>("/stats/summary", { params: { range, date } }).then((r) => r.data),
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
};

export const budgetApi = {
  status: (date?: string) =>
    api.get<BudgetStatus>("/budget/status", { params: { date } }).then((r) => r.data),
};

export const shoppingApi = {
  get: (from: string, to: string) =>
    api.get<ShoppingList>("/shopping-list", { params: { from, to } }).then((r) => r.data),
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

export const aiApi = {
  recognize: (image: string, mimeType?: string) =>
    api
      .post<RecognizeResponse>("/ai/recognize", { image, mimeType }, { timeout: 60000 })
      .then((r) => r.data),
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
