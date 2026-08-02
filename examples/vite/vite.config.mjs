import FileHash from "@vp-tw/unplugin-file-hash/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [FileHash()],
  build: {
    lib: { entry: "src/entry.ts", formats: ["es"], fileName: "index" },
    outDir: "dist",
    emptyOutDir: true,
  },
});
