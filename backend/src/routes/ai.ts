import { randomUUID } from "node:crypto";
import { Router } from "express";
import { GoogleGenAI, Type } from "@google/genai";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { asyncHandler, HttpError } from "../middleware/error.js";
import { fuzzyMatchProduct } from "../lib/match.js";

const router = Router();

const MAX_PRODUCTS_CONTEXT = 200;
const MAX_MEALS_CONTEXT = 30;

const tasteSchema = z.enum(["sweet", "salty", "both", "any"]);

const previousSuggestionSchema = z.object({
  name: z.string(),
  description: z.string().optional(),
  items: z.array(z.object({ name: z.string(), grams: z.number() })),
});

const suggestMealSchema = z.object({
  taste: tasteSchema,
  ingredientHints: z.string().max(2000).optional(),
  notes: z.string().max(2000).optional(),
  previousFeedback: z.string().max(2000).optional(),
  previousSuggestion: previousSuggestionSchema.optional(),
});

const suggestMealFeedbackSchema = z.object({
  suggestionId: z.string().uuid(),
  rating: z.enum(["up", "down"]),
  comment: z.string().max(2000).optional(),
  request: z.record(z.string(), z.unknown()).optional(),
  suggestion: z.record(z.string(), z.unknown()).optional(),
});

function requireGemini() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new HttpError(503, "GEMINI_API_KEY nie jest skonfigurowany w backendzie");
  }
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  return { apiKey, model };
}

async function loadProductContext() {
  const favorites = await prisma.product.findMany({
    where: { isFavorite: true },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  const rest = await prisma.product.findMany({
    where: { isFavorite: false },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
    take: Math.max(0, MAX_PRODUCTS_CONTEXT - favorites.length),
  });
  const seen = new Set<number>();
  const products: { id: number; name: string }[] = [];
  for (const p of [...favorites, ...rest]) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    products.push(p);
    if (products.length >= MAX_PRODUCTS_CONTEXT) break;
  }
  return products;
}

async function loadMealsContext() {
  const meals = await prisma.meal.findMany({
    orderBy: { updatedAt: "desc" },
    take: MAX_MEALS_CONTEXT,
    include: {
      items: { include: { product: { select: { name: true } } } },
    },
  });
  return meals.map((m) => {
    const parts = m.items.map((it) => `${it.product.name} (${Math.round(it.grams)}g)`);
    return `"${m.name}": ${parts.length ? parts.join(", ") : "brak składników"}`;
  });
}

function tasteLabel(taste: z.infer<typeof tasteSchema>): string {
  switch (taste) {
    case "sweet":
      return "słodko (deser, owoce, słodkie dodatki)";
    case "salty":
      return "słono (wytrawne, sól, dania główne)";
    case "both":
      return "mix słodko-słone";
    default:
      return "bez szczególnej preferencji smaku";
  }
}

interface SuggestMealRawItem {
  name: string;
  grams?: number;
  caloriesPer100g?: number;
  proteinPer100g?: number;
  fatPer100g?: number;
  carbsPer100g?: number;
}

interface SuggestMealRaw {
  name: string;
  description?: string;
  items?: SuggestMealRawItem[];
}

const recognizeSchema = z.object({
  image: z.string().min(20),
  mimeType: z.string().optional(),
});

const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];

function parseBase64Image(input: string, fallbackMime?: string): { data: string; mimeType: string } {
  const dataUrlMatch = input.match(/^data:(.+?);base64,(.+)$/);
  let mimeType = fallbackMime ?? "image/jpeg";
  let data = input;
  if (dataUrlMatch) {
    mimeType = dataUrlMatch[1];
    data = dataUrlMatch[2];
  }
  if (!ALLOWED_MIME.includes(mimeType)) {
    throw new HttpError(400, `Nieobsługiwany format obrazu: ${mimeType}`);
  }
  const sizeBytes = Math.ceil((data.length * 3) / 4);
  if (sizeBytes > 6 * 1024 * 1024) {
    throw new HttpError(413, "Obraz jest zbyt duży (max 6 MB)");
  }
  return { data, mimeType };
}

interface RecognizedRaw {
  name: string;
  estimatedGrams?: number;
  confidence?: number;
  caloriesPer100g?: number;
  proteinPer100g?: number;
  fatPer100g?: number;
  carbsPer100g?: number;
}

router.post(
  "/recognize",
  asyncHandler(async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new HttpError(503, "GEMINI_API_KEY nie jest skonfigurowany w backendzie");
    }
    const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";

    const body = recognizeSchema.parse(req.body);
    const { data, mimeType } = parseBase64Image(body.image, body.mimeType);

    const ai = new GoogleGenAI({ apiKey });

    const prompt = `Jesteś asystentem rozpoznawania jedzenia. Spójrz na zdjęcie i ROZŁÓŻ widoczne danie na pojedyncze SKŁADNIKI / SUROWCE — nie nazwy gotowych dań.

Przykłady:
- Pizza z serem → wymień osobno: "Mąka pszenna", "Sos pomidorowy", "Ser mozzarella", "Oliwa z oliwek".
- Kanapka z kurczakiem → "Chleb pszenny", "Pierś z kurczaka grillowana", "Sałata", "Pomidor", "Majonez".
- Spaghetti bolognese → "Makaron spaghetti", "Mięso mielone wołowe", "Sos pomidorowy", "Cebula".
- Sałatka grecka → "Pomidor", "Ogórek", "Ser feta", "Oliwki", "Cebula czerwona", "Oliwa z oliwek".
- Pojedyncze produkty (banan, jabłko, jogurt grecki) — zostaw jako są.

Dla każdego składnika podaj:
- "name": polską nazwę składnika (precyzyjnie, np. "Ser mozzarella" zamiast samo "Ser"; "Pierś z kurczaka" zamiast "Mięso")
- "estimatedGrams": szacowaną wagę składnika na talerzu w gramach (np. 80 dla sera na pizzy, 150 dla mięsa)
- "confidence": pewność rozpoznania od 0 do 1
- "caloriesPer100g", "proteinPer100g", "fatPer100g", "carbsPer100g": typowe wartości odżywcze na 100 g tego składnika (Twoja najlepsza estymacja na podstawie wiedzy o produktach spożywczych)

Zwróć JSON z polem "products" — tablicą obiektów. Jeśli nic nie rozpoznasz — pusta tablica.
Maks 12 składników. Pomiń wodę, sól, pieprz, przyprawy w śladowych ilościach.`;

    let recognizedRaw: RecognizedRaw[] = [];
    let rawText = "";

    try {
      const response = await ai.models.generateContent({
        model,
        contents: [
          {
            role: "user",
            parts: [
              { text: prompt },
              { inlineData: { mimeType, data } },
            ],
          },
        ],
        config: {
          responseMimeType: "application/json",
          responseJsonSchema: {
            type: Type.OBJECT,
            properties: {
              products: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    estimatedGrams: { type: Type.NUMBER },
                    confidence: { type: Type.NUMBER },
                    caloriesPer100g: { type: Type.NUMBER },
                    proteinPer100g: { type: Type.NUMBER },
                    fatPer100g: { type: Type.NUMBER },
                    carbsPer100g: { type: Type.NUMBER },
                  },
                  propertyOrdering: [
                    "name",
                    "estimatedGrams",
                    "confidence",
                    "caloriesPer100g",
                    "proteinPer100g",
                    "fatPer100g",
                    "carbsPer100g",
                  ],
                },
              },
            },
            propertyOrdering: ["products"],
          },
        },
      });
      rawText = response.text ?? "";
      const parsed = JSON.parse(rawText);
      if (Array.isArray(parsed?.products)) {
        recognizedRaw = parsed.products as RecognizedRaw[];
      }
    } catch (err: any) {
      const msg = err?.message || String(err);
      throw new HttpError(502, `Błąd Gemini: ${msg}`);
    }

    const products = await prisma.product.findMany({ select: { id: true, name: true } });

    const nullableNum = (v: unknown): number | null =>
      typeof v === "number" && v >= 0 && Number.isFinite(v) ? Math.round(v * 10) / 10 : null;

    const recognized = recognizedRaw
      .filter((r) => r && typeof r.name === "string" && r.name.trim().length > 0)
      .map((r) => {
        const match = fuzzyMatchProduct(r.name, products);
        return {
          name: r.name.trim(),
          estimatedGrams:
            typeof r.estimatedGrams === "number" && r.estimatedGrams > 0
              ? Math.round(r.estimatedGrams)
              : 100,
          confidence:
            typeof r.confidence === "number"
              ? Math.max(0, Math.min(1, Math.round(r.confidence * 100) / 100))
              : null,
          suggestedMacros: {
            caloriesPer100g: nullableNum(r.caloriesPer100g),
            proteinPer100g: nullableNum(r.proteinPer100g),
            fatPer100g: nullableNum(r.fatPer100g),
            carbsPer100g: nullableNum(r.carbsPer100g),
          },
          match: match.product
            ? { productId: match.product.id, productName: match.product.name, score: match.score }
            : null,
        };
      });

    res.json({ recognized, rawText });
  }),
);

const suggestProductSchema = z
  .object({
    image: z.string().min(20).optional(),
    mimeType: z.string().optional(),
    description: z.string().min(3).max(2000).optional(),
  })
  .refine((v) => Boolean(v.image?.trim() || v.description?.trim()), {
    message: "Podaj zdjęcie produktu lub opis tekstowy",
  });

interface SuggestProductRaw {
  name?: string;
  confidence?: number;
  caloriesPer100g?: number;
  proteinPer100g?: number;
  fatPer100g?: number;
  carbsPer100g?: number;
  notes?: string;
  price?: number;
  weightG?: number;
  storeName?: string;
}

router.post(
  "/suggest-product",
  asyncHandler(async (req, res) => {
    const { apiKey, model } = requireGemini();
    const body = suggestProductSchema.parse(req.body);

    const desc = body.description?.trim() ?? "";
    let imagePart: { inlineData: { mimeType: string; data: string } } | null = null;
    if (body.image) {
      const { data, mimeType } = parseBase64Image(body.image, body.mimeType);
      imagePart = { inlineData: { mimeType, data } };
    }

    const prompt = `Jesteś asystentem bazy produktów spożywczych. Użytkownik chce dodać JEDEN produkt do swojej bazy z makrami na 100 g.

${desc ? `OPIS OD UŻYTKOWNIKA:\n"${desc}"\n` : ""}${imagePart ? "Na załączonym zdjęciu widać produkt spożywczy (opakowanie, etykieta, surowy składnik itp.)." : ""}

Zwróć JSON z polami:
- "name": precyzyjna polska nazwa produktu (np. "Jogurt grecki naturalny 10%", "Masło ekstra 82%", "Pierś z kurczaka surowa")
- "confidence": pewność od 0 do 1
- "caloriesPer100g", "proteinPer100g", "fatPer100g", "carbsPer100g": wartości na 100 g (jeśli widać etykietę — odczytaj z niej; inaczej najlepsza estymacja)
- "price": cena całego opakowania w PLN (odczytaj ze zdjęcia lub opisu, a jeśli brak, oszacuj typową cenę detaliczną w Polsce; dodatnia liczba lub null)
- "weightG": masa tego opakowania w gramach (odczytaj lub oszacuj typowe opakowanie; dla produktów na wagę przyjmij 1000 g i cenę za kilogram; dodatnia liczba lub null)
- "storeName": sklep podany w opisie lub widoczny na zdjęciu, a jeśli brak, zasugeruj prawdopodobny sklep w Polsce oferujący produkt (nazwa lub null)
- "notes": zaznacz, czy cena, waga i sklep zostały odczytane, czy oszacowane; krótkie wyjaśnienie (1 zdanie) skąd wzięto wartości lub co rozpoznano

Zwróć dokładnie JEDEN produkt — nie listę składników dania.`;

    const ai = new GoogleGenAI({ apiKey });
    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
      { text: prompt },
    ];
    if (imagePart) parts.push(imagePart);

    let parsed: SuggestProductRaw = {};
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [{ role: "user", parts }],
        config: {
          responseMimeType: "application/json",
          responseJsonSchema: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              confidence: { type: Type.NUMBER },
              caloriesPer100g: { type: Type.NUMBER },
              proteinPer100g: { type: Type.NUMBER },
              fatPer100g: { type: Type.NUMBER },
              carbsPer100g: { type: Type.NUMBER },
              price: { type: [Type.NUMBER, Type.NULL] },
              weightG: { type: [Type.NUMBER, Type.NULL] },
              storeName: { type: [Type.STRING, Type.NULL] },
              notes: { type: Type.STRING },
            },
            propertyOrdering: [
              "name",
              "confidence",
              "caloriesPer100g",
              "proteinPer100g",
              "fatPer100g",
              "carbsPer100g",
              "price",
              "weightG",
              "storeName",
              "notes",
            ],
          },
        },
      });
      parsed = JSON.parse(response.text ?? "{}") as SuggestProductRaw;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new HttpError(502, `Błąd Gemini: ${msg}`);
    }

    const name =
      typeof parsed.name === "string" && parsed.name.trim() ? parsed.name.trim() : null;
    if (!name) {
      throw new HttpError(422, "AI nie rozpoznało produktu — spróbuj jaśniejsze zdjęcie lub dokładniejszy opis");
    }

    const nullableNum = (v: unknown): number | null =>
      typeof v === "number" && v >= 0 && Number.isFinite(v) ? Math.round(v * 10) / 10 : null;

    const products = await prisma.product.findMany({ select: { id: true, name: true } });
    const match = fuzzyMatchProduct(name, products);

    res.json({
      product: {
        name,
        confidence:
          typeof parsed.confidence === "number"
            ? Math.max(0, Math.min(1, Math.round(parsed.confidence * 100) / 100))
            : null,
        suggestedMacros: {
          caloriesPer100g: nullableNum(parsed.caloriesPer100g),
          proteinPer100g: nullableNum(parsed.proteinPer100g),
          fatPer100g: nullableNum(parsed.fatPer100g),
          carbsPer100g: nullableNum(parsed.carbsPer100g),
        },
        suggestedPrice: {
          price: typeof parsed.price === "number" && Number.isFinite(parsed.price) && parsed.price > 0
            ? Math.max(0.01, Math.round(parsed.price * 100) / 100) : null,
          weightG: typeof parsed.weightG === "number" && Number.isFinite(parsed.weightG) && parsed.weightG > 0
            ? parsed.weightG : null,
          storeName: typeof parsed.storeName === "string" ? parsed.storeName.trim().slice(0, 60) || null : null,
        },
        notes: typeof parsed.notes === "string" ? parsed.notes.trim() : "",
      },
      match: match.product
        ? { productId: match.product.id, productName: match.product.name, score: match.score }
        : null,
    });
  }),
);

router.post(
  "/suggest-meal",
  asyncHandler(async (req, res) => {
    const { apiKey, model } = requireGemini();
    const body = suggestMealSchema.parse(req.body);

    const products = await loadProductContext();
    const mealsLines = await loadMealsContext();

    const productList =
      products.length > 0
        ? products.map((p) => `- ${p.name}`).join("\n")
        : "(baza produktów jest pusta — zaproponuj w pełni własne, kreatywne składniki)";

    const mealsBlock =
      mealsLines.length > 0
        ? mealsLines.join("\n")
        : "(użytkownik nie ma jeszcze zapisanych posiłków)";

    let feedbackBlock = "";
    if (body.previousFeedback?.trim()) {
      feedbackBlock += `\nUżytkownik odrzucił poprzednią propozycję. Komentarz: "${body.previousFeedback.trim()}"\n`;
    }
    if (body.previousSuggestion) {
      const prevItems = body.previousSuggestion.items
        .map((i) => `${i.name} (${i.grams}g)`)
        .join(", ");
      feedbackBlock += `Poprzednia propozycja: "${body.previousSuggestion.name}" — składniki: ${prevItems}.\n`;
      feedbackBlock += "Zaproponuj coś innego, uwzględniając feedback.\n";
    }

    const hints = body.ingredientHints?.trim()
      ? `Preferowane / wymagane składniki: ${body.ingredientHints.trim()}`
      : "";
    const notes = body.notes?.trim() ? `Dodatkowe uwagi: ${body.notes.trim()}` : "";

    const prompt = `Jesteś kreatywnym dietetykiem i kucharzem. Twoim zadaniem jest zaproponować NOWY, ciekawy posiłek — nie tylko składać go wyłącznie z listy produktów użytkownika.

Preferencja smaku: ${tasteLabel(body.taste)}
${hints}
${notes}
${feedbackBlock}

ISTNIEJĄCE POSIŁKI UŻYTKOWNIKA (inspiracja stylu żywienia — nie kopiuj 1:1):
${mealsBlock}

PRODUKTY W BAZIE UŻYTKOWNIKA (opcjonalna inspiracja — możesz użyć kilku, ale NIE musisz ograniczać się do tej listy):
${productList}

ZASADY KREATYWNOŚCI:
- Zaproponuj JEDEN posiłek po polsku z 3–8 składnikami.
- Mieszaj: część składników może odpowiadać produktom z bazy (użyj wtedy DOKŁADNIE tej nazwy z listy), ale co najmniej 2–3 składniki powinny być NOWE pomysły (nieobecne w bazie) — np. inne warzywa, przyprawy, dodatki, które pasują do smaku i uwag użytkownika.
- Bądź odważny: nowe kombinacje, sezonowe składniki, różnorodność — nie powtarzaj w kółko tego samego co w istniejących posiłkach.
- Dla KAŻDEGO składnika podaj realistyczne makra na 100 g: caloriesPer100g, proteinPer100g, fatPer100g, carbsPer100g (Twoja najlepsza estymacja).

Odpowiedź JSON:
- "name": krótka nazwa dania
- "description": 1–2 zdania dlaczego ten zestaw pasuje (w tym co jest nowe / kreatywne)
- "items": tablica z polami "name", "grams" oraz makrami / 100 g`;

    const ai = new GoogleGenAI({ apiKey });
    let rawText = "";
    let parsed: SuggestMealRaw = { name: "", items: [] };

    try {
      const response = await ai.models.generateContent({
        model,
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: {
          responseMimeType: "application/json",
          responseJsonSchema: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              description: { type: Type.STRING },
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    grams: { type: Type.NUMBER },
                    caloriesPer100g: { type: Type.NUMBER },
                    proteinPer100g: { type: Type.NUMBER },
                    fatPer100g: { type: Type.NUMBER },
                    carbsPer100g: { type: Type.NUMBER },
                  },
                  propertyOrdering: [
                    "name",
                    "grams",
                    "caloriesPer100g",
                    "proteinPer100g",
                    "fatPer100g",
                    "carbsPer100g",
                  ],
                },
              },
            },
            propertyOrdering: ["name", "description", "items"],
          },
        },
      });
      rawText = response.text ?? "";
      parsed = JSON.parse(rawText) as SuggestMealRaw;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new HttpError(502, `Błąd Gemini: ${msg}`);
    }

    const nullableNum = (v: unknown): number | null =>
      typeof v === "number" && v >= 0 && Number.isFinite(v) ? Math.round(v * 10) / 10 : null;

    const itemsRaw = Array.isArray(parsed?.items) ? parsed.items : [];
    const items = itemsRaw
      .filter((it) => it && typeof it.name === "string" && it.name.trim().length > 0)
      .map((it) => {
        const name = it.name.trim();
        const grams =
          typeof it.grams === "number" && it.grams > 0 ? Math.round(it.grams) : 100;
        const match = fuzzyMatchProduct(name, products);
        const suggestedMacros = {
          caloriesPer100g: nullableNum(it.caloriesPer100g),
          proteinPer100g: nullableNum(it.proteinPer100g),
          fatPer100g: nullableNum(it.fatPer100g),
          carbsPer100g: nullableNum(it.carbsPer100g),
        };
        return {
          name,
          grams,
          isFromDatabase: Boolean(match.product),
          suggestedMacros,
          match: match.product
            ? { productId: match.product.id, productName: match.product.name, score: match.score }
            : null,
        };
      });

    const suggestionId = randomUUID();
    res.json({
      suggestionId,
      suggestion: {
        name: typeof parsed.name === "string" && parsed.name.trim() ? parsed.name.trim() : "Propozycja posiłku",
        description:
          typeof parsed.description === "string" ? parsed.description.trim() : "",
        items,
      },
      rawText,
    });
  }),
);

router.post(
  "/suggest-meal/feedback",
  asyncHandler(async (req, res) => {
    const body = suggestMealFeedbackSchema.parse(req.body);
    await prisma.aiMealSuggestionFeedback.create({
      data: {
        suggestionId: body.suggestionId,
        rating: body.rating,
        comment: body.comment?.trim() || null,
        requestJson: JSON.stringify(body.request ?? {}),
        suggestionJson: JSON.stringify(body.suggestion ?? {}),
      },
    });
    res.status(201).json({ ok: true });
  }),
);

export default router;
