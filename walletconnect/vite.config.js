import { defineConfig } from "vite";

export default defineConfig({
  define: {
    "process.env.NODE_ENV": JSON.stringify("production")
  },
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
