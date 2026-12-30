import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// In development Vite serves the frontend and forwards /api to the server.
// In production the server serves the built files itself, so there is one port.
export default defineConfig({
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: {
      "/api": "http://127.0.0.1:8787",
      // The app icon is each person's own. See server/icons.ts.
      "^/(icon|apple-touch-icon|manifest)[^/]*[.](png|svg|webmanifest)$": "http://127.0.0.1:8787",
    },
  },
  build: { outDir: "dist" },
  test: { include: ["tests/**/*.test.ts"] },
});
