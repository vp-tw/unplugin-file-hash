import vue from "@vitejs/plugin-vue";
import FileHash from "@vp-tw/unplugin-file-hash/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [vue(), FileHash()],
  build: {
    lib: { entry: "src/Box.vue", formats: ["es"], fileName: "index" },
    outDir: "dist",
    emptyOutDir: true,
    minify: false,
    rollupOptions: { external: ["vue"] },
  },
});
