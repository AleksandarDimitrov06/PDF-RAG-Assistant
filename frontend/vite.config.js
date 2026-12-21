import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";


const target = process.env.API_URL || "http://localhost:8000";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": {
        target,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ""),
        timeout: 120000,
        proxyTimeout: 120000,
      },
    },
  },
});
