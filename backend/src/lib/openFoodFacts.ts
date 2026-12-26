/** Open Food Facts — tylko odczyt, wyszukiwanie po nazwie (cgi/search.pl). */

const DEFAULT_BASE = "https://world.openfoodfacts.org";
const USER_AGENT =
  process.env.OFF_USER_AGENT ?? "FoodApp/1.0 (+https://world.openfoodfacts.org/discover)";

export type OffSearchHit = {
  code: string;
  name: string;
  caloriesPer100g: number;
  proteinPer100g: number;
  fatPer100g: number;
  carbsPer100g: number;
  sourceUrl: string;
};

export type OffProductHit = OffSearchHit & {
  fiberPer100g: number | null;
  sugarsPer100g: number | null;
  saturatedFatPer100g: number | null;
  saltPer100g: number | null;
  allergens: string | null;
};

function numFromNutriments(n: Record<string, unknown>, ...keys: string[]): number | null {
  for (const k of keys) {
    const v = n[k];
    if (typeof v === "number" && Number.isFinite(v)) return v;
    if (typeof v === "string") {
      const x = Number(v.replace(",", "."));
      if (Number.isFinite(x)) return x;
    }
  }
  return null;
}

function extractPer100g(product: Record<string, unknown>): {
  caloriesPer100g: number;
  proteinPer100g: number;
  fatPer100g: number;
  carbsPer100g: number;
} {
  const n = (product.nutriments as Record<string, unknown> | undefined) ?? {};
  let kcal = numFromNutriments(n, "energy-kcal_100g", "energy-kcal_value", "energy-kcal");
  if (kcal == null) {
    const kj = numFromNutriments(n, "energy-kj_100g", "energy-kj_value", "energy-kj");
    if (kj != null) kcal = kj / 4.184;
  }
  const protein = numFromNutriments(n, "proteins_100g", "proteins_value", "proteins");
  const fat = numFromNutriments(n, "fat_100g", "fat_value", "fat");
  const carbs = numFromNutriments(n, "carbohydrates_100g", "carbohydrates_value", "carbohydrates");
  const round = (x: number) => Math.round(x * 100) / 100;
  return {
    caloriesPer100g: kcal != null ? round(kcal) : 0,
    proteinPer100g: protein != null ? round(protein) : 0,
    fatPer100g: fat != null ? round(fat) : 0,
    carbsPer100g: carbs != null ? round(carbs) : 0,
  };
}

function pickName(product: Record<string, unknown>, code: string): string {
  const pl = product.product_name_pl;
  const en = product.product_name;
  const gen = product.generic_name;
  const raw =
    (typeof pl === "string" && pl.trim()) ||
    (typeof en === "string" && en.trim()) ||
    (typeof gen === "string" && gen.trim()) ||
    "";
  return raw || `Produkt ${code}`;
}

export async function searchOpenFoodFactsByName(query: string, pageSize: number): Promise<OffSearchHit[]> {
  const base = (process.env.OFF_BASE_URL ?? DEFAULT_BASE).replace(/\/$/, "");
  const url = new URL(`${base}/cgi/search.pl`);
  url.searchParams.set("search_terms", query);
  url.searchParams.set("search_simple", "1");
  url.searchParams.set("action", "process");
  url.searchParams.set("json", "1");
  url.searchParams.set("page_size", String(pageSize));

  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), 12_000);
  let res: Response;
  try {
    res = await fetch(url.toString(), {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: ac.signal,
    });
  } finally {
    clearTimeout(t);
  }

  if (!res.ok) {
    throw new Error(`OFF HTTP ${res.status}`);
  }
  const ct = res.headers.get("content-type") ?? "";
  if (!ct.includes("json")) {
    throw new Error("OFF returned non-JSON");
  }
  const data = (await res.json()) as { products?: unknown[] };
  const products = Array.isArray(data.products) ? data.products : [];

  const out: OffSearchHit[] = [];
  for (const raw of products) {
    if (!raw || typeof raw !== "object") continue;
    const p = raw as Record<string, unknown>;
    const code = String(p.code ?? "").trim();
    if (!code) continue;
    const name = pickName(p, code);
    const macros = extractPer100g(p);
    out.push({
      code,
      name,
      ...macros,
      sourceUrl: `https://world.openfoodfacts.org/product/${code}`,
    });
  }
  return out;
}

export async function getOpenFoodFactsByBarcode(barcode: string): Promise<OffProductHit | null> {
  const base = (process.env.OFF_BASE_URL ?? DEFAULT_BASE).replace(/\/$/, "");
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), 12_000);
  let res: Response;
  try {
    res = await fetch(`${base}/api/v2/product/${encodeURIComponent(barcode)}.json`, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: ac.signal,
    });
  } finally {
    clearTimeout(t);
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`OFF HTTP ${res.status}`);
  const data = (await res.json()) as { status?: number; product?: Record<string, unknown> };
  if (data.status !== 1 || !data.product) return null;
  const p = data.product;
  const n = (p.nutriments as Record<string, unknown> | undefined) ?? {};
  const nullable = (...keys: string[]) => {
    const value = numFromNutriments(n, ...keys);
    return value == null ? null : Math.round(value * 100) / 100;
  };
  const allergensRaw = p.allergens_tags;
  const allergens = Array.isArray(allergensRaw)
    ? allergensRaw.map(String).map((x) => x.replace(/^[a-z]{2}:/, "")).join(", ") || null
    : null;
  return {
    code: barcode,
    name: pickName(p, barcode),
    ...extractPer100g(p),
    fiberPer100g: nullable("fiber_100g", "fiber_value"),
    sugarsPer100g: nullable("sugars_100g", "sugars_value"),
    saturatedFatPer100g: nullable("saturated-fat_100g", "saturated-fat_value"),
    saltPer100g: nullable("salt_100g", "salt_value"),
    allergens,
    sourceUrl: `https://world.openfoodfacts.org/product/${barcode}`,
  };
}
