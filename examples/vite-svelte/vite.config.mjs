import { svelte } from "@sveltejs/vite-plugin-svelte";
import FileHash from "@vp-tw/unplugin-file-hash/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [svelte(), FileHash()],
  build: {
    lib: { entry: "src/Box.svelte", formats: ["es"], fileName: "index" },
    outDir: "dist",
    emptyOutDir: true,
    minify: false,
    rollupOptions: { external: [/^svelte(\/.*)?$/] },
  },
});
