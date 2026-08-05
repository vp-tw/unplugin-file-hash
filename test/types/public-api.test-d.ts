import type { RollupPlugin, VitePlugin } from "unplugin";

import { FILE_HASH } from "../../src/runtime.js";
import { defineConfig, type FileHashConfig } from "../../src/config-entry.js";
import FileHashRollup from "../../src/adapters/rollup.js";
import FileHashVite from "../../src/adapters/vite.js";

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

// The adapters must expose unplugin's plugin aliases. A structurally equal but
// separately declared plugin type would satisfy these, so the published
// declarations are also size-checked in scripts/e2e-packed.mjs.
FileHashVite() satisfies VitePlugin | VitePlugin[];
FileHashVite({ salt: "value", length: 12 }) satisfies VitePlugin | VitePlugin[];
FileHashRollup() satisfies RollupPlugin | RollupPlugin[];
FileHashRollup({ configFile: false }) satisfies RollupPlugin | RollupPlugin[];

// @ts-expect-error Unknown plugin options are not part of the public API.
FileHashVite({ algorithm: "sha256" });

// @ts-expect-error fileHash() was removed from the public API in v0.2.
import { fileHash } from "../../src/runtime.js";
void fileHash;
