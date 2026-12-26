import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";

export default async function setup() {
  const dir = mkdtempSync(join(tmpdir(), "food-app-"));
  const cleanup = () => rmSync(dir, { recursive: true, force: true });
  process.env.DATABASE_URL = "file:" + join(dir, "test.db");
  process.env.GEMINI_API_KEY = "";
  try {
    for (const command of ["db:migrate", "seed"]) {
      execFileSync(process.execPath, [process.env.npm_execpath, "-w", "backend", "run", command], { stdio: "inherit" });
    }
    const db = new PrismaClient();
    try {
      const product = await db.product.findFirstOrThrow({ where: { name: "Płatki owsiane" } });
      const meal = await db.meal.create({
        data: { name: "Owsianka", items: { create: { productId: product.id, grams: 100 } } },
      });
      await db.diaryEntry.create({ data: { date: new Date("2020-01-01"), mealId: meal.id, mealLabel: "Śniadanie" } });
    } finally {
      await db.$disconnect();
    }
    return cleanup;
  } catch (error) {
    cleanup();
    throw error;
  }
}
