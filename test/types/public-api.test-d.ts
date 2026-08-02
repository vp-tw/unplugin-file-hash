import { FILE_HASH } from "../../src/runtime.js";
import { defineConfig, type FileHashConfig } from "../../src/config-entry.js";

FILE_HASH satisfies string;
const config = defineConfig({ rules: [{ include: "src/**", length: 12 }] });
config satisfies FileHashConfig;
config.rules[0].include satisfies "src/**";

defineConfig({
  length: 10,
  // @ts-expect-error Unknown config keys are not part of the public API.
  algorithm: "sha256",
});
defineConfig({
  rules: [
    // @ts-expect-error A rule requires an include pattern.
    {
      length: 12,
    },
  ],
});
defineConfig({
  rules: [
    {
      include: "src/**",
      // @ts-expect-error root is a top-level setting only.
      root: "./src",
    },
  ],
});

// @ts-expect-error fileHash() was removed from the public API in v0.2.
import { fileHash } from "../../src/runtime.js";
void fileHash;
