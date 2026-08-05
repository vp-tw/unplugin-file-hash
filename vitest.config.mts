import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Examples own their test runs: they configure the plugin themselves, and
    // the runtime guard throws when a module is loaded without it.
    include: ["test/**/*.test.ts"],
  },
});
