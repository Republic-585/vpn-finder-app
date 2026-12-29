import { defineConfig } from "vite";

export default defineConfig({
  build: {
    outDir: "../assets/js/reown-appkit",
    emptyOutDir: true,
    target: "es2022",
    rollupOptions: {
      output: { inlineDynamicImports: true }
    },
    lib: {
      entry: "src/main.js",
      formats: ["es"],
      fileName: () => "reown-appkit.js"
    }
  }
});