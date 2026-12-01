import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In sviluppo /api va al backend Flask (porta 5000); in produzione Flask serve dist/.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { "/api": "http://127.0.0.1:5000" } },
  worker: { format: "es" },
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("maplibre-gl")) return "maplibre";
          if (id.includes("/three/")) return "three";
          if (id.includes("gsap") || id.includes("lenis")) return "motion";
        },
      },
    },
  },
});
