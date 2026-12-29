import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  base: "/mc/carpet-mapart/",
  build: {
    outDir: "../../dist/mc/carpet-mapart",
    emptyOutDir: true
  }
});