export const SOURCE_PACKAGE = "@vp-tw/unplugin-file-hash";
export const HASH_SCHEMA_VERSION = 1 as const;
export const DEFAULT_LENGTH = 10;
export const MIN_LENGTH = 4;
export const MAX_LENGTH = 43;
export const CONFIG_EXTENSIONS = [
  "ts",
  "mts",
  "cts",
  "js",
  "mjs",
  "cjs",
  "json",
] as const;

export const CONFIG_BASENAME = "file-hash.config";
