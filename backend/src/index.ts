import "dotenv/config";
import express from "express";
import cors from "cors";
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
import { errorHandler } from "./middleware/error.js";

const app = express();
const PORT = Number(process.env.PORT ?? 3001);

app.use(cors());
app.use(express.json({ limit: "10mb" }));

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", time: new Date().toISOString() });
});

app.use("/api/products", productsRouter);
app.use("/api/tags", tagsRouter);
app.use("/api/stores", storesRouter);
app.use("/api/meals", mealsRouter);
app.use("/api/diary", diaryRouter);
app.use("/api/water", waterRouter);
app.use("/api/profile", profileRouter);
app.use("/api/stats", statsRouter);
app.use("/api/budget", budgetRouter);
app.use("/api/shopping-list", shoppingRouter);
app.use("/api/ai", aiRouter);
app.use("/api/export", exportRouter);
app.use("/api/openfoodfacts", openFoodFactsRouter);

app.use(errorHandler);

app.listen(PORT, "0.0.0.0", () => {
  console.log(`[backend] listening on http://127.0.0.1:${PORT} (wszystkie interfejsy)`);
});
