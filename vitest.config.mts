import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Examples own their test runs: they configure the plugin themselves, and
    // the runtime guard throws when a module is loaded without it. Everything
    // outside examples/ stays discoverable by the default patterns.
    exclude: [...configDefaults.exclude, "examples/**"],
  },
});
