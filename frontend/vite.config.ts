import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const labBase = process.env.VITE_API_BASE || "";

export default defineConfig({
  plugins: [react()],
  base: labBase ? `${labBase.replace(/\/$/, "")}/` : "/",
  server: {
    port: 5174,
    host: true,
    allowedHosts: true,
    hmr: labBase ? false : true,
    proxy: {
      "/v1": "http://127.0.0.1:8100",
      "/health": "http://127.0.0.1:8100",
    },
  },
});
