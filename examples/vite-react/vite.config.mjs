import react from "@vitejs/plugin-react";
import FileHash from "@vp-tw/unplugin-file-hash/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), FileHash()],
  build: {
    lib: { entry: "src/Box.tsx", formats: ["es"], fileName: "index" },
    outDir: "dist",
    emptyOutDir: true,
    minify: false,
    rollupOptions: { external: ["react", "react/jsx-runtime"] },
  },
});
