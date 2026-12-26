import { Router } from "express";
import { z } from "zod";
import { asyncHandler, HttpError } from "../middleware/error.js";
import { getOpenFoodFactsByBarcode, searchOpenFoodFactsByName } from "../lib/openFoodFacts.js";

const router = Router();

router.get(
  "/barcode/:barcode",
  asyncHandler(async (req, res) => {
    const barcode = req.params.barcode.trim();
    if (!/^\d{6,32}$/.test(barcode)) throw new HttpError(400, "Nieprawidłowy kod EAN");
    try {
      const result = await getOpenFoodFactsByBarcode(barcode);
      if (!result) throw new HttpError(404, "Nie znaleziono produktu w Open Food Facts");
      res.json(result);
    } catch (e) {
      if (e instanceof HttpError) throw e;
      const msg = e instanceof Error ? e.message : "OFF error";
      throw new HttpError(502, `Open Food Facts: ${msg}`);
    }
  }),
);

const searchQuerySchema = z.object({
  q: z.string().trim().min(2, "min 2 znaki").max(120),
  limit: z.coerce.number().int().min(1).max(25).optional().default(15),
});

router.get(
  "/search",
  asyncHandler(async (req, res) => {
    const parsed = searchQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      throw new HttpError(400, first?.message ?? "Nieprawidłowe zapytanie");
    }
    const { q, limit } = parsed.data;
    try {
      const results = await searchOpenFoodFactsByName(q, limit);
      res.json({ results });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "OFF error";
      throw new HttpError(502, `Open Food Facts: ${msg}`);
    }
  }),
);

export default router;
