import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  return {
    base: env.VITE_BASE || "/",
    publicDir: env.VITE_DEMO_ONLY === "true" ? false : "public",
    plugins: [react()],
    build: {
      rollupOptions: { output: { manualChunks: { maps: ["leaflet"] } } },
    },
    server: {
      proxy: {
        "/v1": {
          target: env.API_PROXY_TARGET || "http://127.0.0.1:18088",
          changeOrigin: true,
          ws: true,
        },
      },
    },
  };
});
