import { defineConfig } from "tsdown";

export default defineConfig({
  entry: {
    runtime: "src/runtime.ts",
    config: "src/config-entry.ts",
    vite: "src/adapters/vite.ts",
    rollup: "src/adapters/rollup.ts",
  },
  outDir: "dist",
  format: ["esm", "cjs"],
  dts: true,
  sourcemap: true,
  clean: true,
  treeshake: true,
  platform: "node",
  fixedExtension: true,
});
