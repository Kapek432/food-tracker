import "dotenv/config";
import { open } from "node:fs/promises";
import { resolve } from "node:path";

// Prisma resolves relative SQLite paths from the schema directory.
const url = process.env.DATABASE_URL;
if (!url?.startsWith("file:")) throw new Error("Set DATABASE_URL in backend/.env (see .env.example)");
const path = resolve("prisma", url.slice(5).split("?")[0]);
const file = await open(path, "a");
await file.close();
