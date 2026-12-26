import "dotenv/config";
import { createApp } from "./app.js";

const PORT = Number(process.env.PORT ?? 3001);

createApp().listen(PORT, "127.0.0.1", () => {
  console.log(`[backend] listening on http://127.0.0.1:${PORT}`);
});
