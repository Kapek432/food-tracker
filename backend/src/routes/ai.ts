import { Router } from "express";
import { GoogleGenAI, Type } from "@google/genai";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { asyncHandler, HttpError } from "../middleware/error.js";
import { fuzzyMatchProduct } from "../lib/match.js";

const router = Router();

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

export default router;
