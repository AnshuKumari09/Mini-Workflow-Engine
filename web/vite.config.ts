import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The UI calls /api/*, the dev server forwards it to the Express API on :3000.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:3000",
        rewrite: (p) => p.replace(/^\/api/, ""),
      },
    },
  },
});
