import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    host: "0.0.0.0", // let Docker expose internally
    port: 5173,
    allowedHosts: ["mexp.sayuj.net"], // so vite doesn’t block it
  },
  preview: {
    port: 5173,
    host: "0.0.0.0",
  },
});
