import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const dirname = path.dirname(fileURLToPath(import.meta.url));

// Worktree ports: dev-one injects SILVFOX_PORT_OFFSET into dev children; keep
// this config self-contained so it also resolves before contracts is built.
const portOffset = Number(process.env.SILVFOX_PORT_OFFSET ?? 0) || 0;
const apiPort = Number(process.env.CHAIN_HUB_PORT ?? 0) || 2342 + portOffset;
const webPort = Number(process.env.CHAIN_HUB_WEB_PORT ?? 0) || 4320 + portOffset;

export default defineConfig({
  plugins: [react(), tailwindcss()],
  clearScreen: false,
  resolve: {
    alias: {
      "@": path.resolve(dirname, "./src")
    }
  },
  server: {
    host: "127.0.0.1",
    port: webPort,
    strictPort: true,
    proxy: {
      "/api": {
        target: `http://127.0.0.1:${apiPort}`,
        changeOrigin: true
      }
    }
  },
  build: {
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules")) {
            // CodeMirror is left out on purpose: the editor is lazy-loaded, and a named chunk
            // pulled shared helpers into it, which made the entry preload all of it.
            if (id.includes("lucide-react") || id.includes("@radix-ui") || id.includes("cmdk")) {
              return "vendor-ui";
            }
            if (
              id.includes("/react/") ||
              id.includes("/react-dom/") ||
              id.includes("/react-router/") ||
              id.includes("/@tanstack/")
            ) {
              return "vendor-react";
            }
          }
        }
      }
    }
  }
});
