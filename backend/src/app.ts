import activitiesRouter from "./routes/activities.js";
import express from "express";
import productsRouter from "./routes/products.js";
import tagsRouter from "./routes/tags.js";
import storesRouter from "./routes/stores.js";
import mealsRouter from "./routes/meals.js";
import diaryRouter from "./routes/diary.js";
import waterRouter from "./routes/water.js";
import profileRouter from "./routes/profile.js";
import statsRouter from "./routes/stats.js";
import budgetRouter from "./routes/budget.js";
import shoppingRouter from "./routes/shopping.js";
import aiRouter from "./routes/ai.js";
import exportRouter from "./routes/export.js";
import openFoodFactsRouter from "./routes/openFoodFacts.js";
import pantryRouter from "./routes/pantry.js";
import measurementsRouter from "./routes/measurements.js";
import backupRouter from "./routes/backup.js";
import { errorHandler } from "./middleware/error.js";

export function createApp() {
  const app = express();
  // The Vite proxy preserves Host so browser requests stay on the same origin.
  app.use((req, res, next) => {
    const host = req.get("host");
    const origin = req.get("origin");
    if (!host || !/^(localhost|127\.0\.0\.1)(:\d{1,5})?$/i.test(host)
      || (origin !== undefined && origin !== `http://${host}`)) {
      return res.status(403).json({ error: "Niedozwolony host lub źródło żądania" });
    }
    next();
  });
  app.use(express.json({ limit: "10mb" }));
  app.get("/api/health", (_req, res) => res.json({ status: "ok", time: new Date().toISOString() }));
  app.use("/api/products", productsRouter);
  app.use("/api/tags", tagsRouter);
  app.use("/api/stores", storesRouter);
  app.use("/api/meals", mealsRouter);
  app.use("/api/diary", diaryRouter);
  app.use("/api/water", waterRouter);
  app.use("/api/activities", activitiesRouter);
  app.use("/api/profile", profileRouter);
  app.use("/api/stats", statsRouter);
  app.use("/api/budget", budgetRouter);
  app.use("/api/shopping-list", shoppingRouter);
  app.use("/api/ai", aiRouter);
  app.use("/api/export", exportRouter);
  app.use("/api/openfoodfacts", openFoodFactsRouter);
  app.use("/api/pantry", pantryRouter);
  app.use("/api/measurements", measurementsRouter);
  app.use("/api/backup", backupRouter);
  app.use(errorHandler);
  return app;
}
