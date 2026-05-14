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
