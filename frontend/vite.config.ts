import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import basicSsl from "@vitejs/plugin-basic-ssl";
import path from "node:path";

export default defineConfig({
  plugins: [react(), basicSsl()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    /** Jawny adres IPv4 — dostęp z telefonu w LAN. */
    host: "0.0.0.0",
    port: 5173,
    strictPort: true,
    /** HTTPS z pluginu basic-ssl — HMR po WSS na tym samym porcie. */
    hmr: { protocol: "wss", clientPort: 5173 },
    proxy: {
      "/api": {
        target: "http://127.0.0.1:3001",
        changeOrigin: true,
      },
    },
  },
});
