import {
  FILE_HASH,
  fileHash,
  type FileHashCallOptions,
  type FileHashParameter,
} from "../../src/runtime.js";
import { defineConfig, type FileHashConfig } from "../../src/config-entry.js";

FILE_HASH satisfies string;
fileHash();
fileHash("root", 1, true, null);
const options: FileHashCallOptions = { salt: "x", length: 12 };
fileHash(options, "root");
const parameter: FileHashParameter = false;
void parameter;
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

// @ts-expect-error Objects are not parameters.
fileHash({ value: "root" });
// @ts-expect-error undefined is not supported.
fileHash(undefined);
// @ts-expect-error bigint is not supported.
fileHash(1n);
