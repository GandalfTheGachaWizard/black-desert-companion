import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
import { devProxy } from "./scripts/dev-proxy";
import pkg from "./package.json" with { type: "json" };

// Browser/dev mode: /__fetch and /__img mirror the Rust http_get command and bdoimg:// scheme,
// so the same frontend runs in a plain browser (and in headless screenshot tests) with live data.
export default defineConfig({
  plugins: [react(), tailwindcss(), devProxy()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) }, // single source of truth: package.json (bumped by CI)
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  clearScreen: false,
  server: { port: 1420, strictPort: true, watch: { ignored: ["**/src-tauri/**", "**/.cache/**"] } },
  envPrefix: ["VITE_", "TAURI_"],
  build: { target: "es2022", chunkSizeWarningLimit: 2500 },
});