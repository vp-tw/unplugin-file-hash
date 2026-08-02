import { DEFAULT_LENGTH } from "../core/constants.js";
import type { FileHashConfig, FileHashRule } from "./types.js";

export interface MergedConfig {
  readonly root: string;
  readonly salt: string;
  readonly length: number;
  readonly rules: readonly FileHashRule[];
}

export function mergeConfig(
  fileConfig: FileHashConfig | undefined,
  inlineConfig: FileHashConfig | undefined,
): MergedConfig {
  return {
    root: inlineConfig?.root ?? fileConfig?.root ?? ".",
    salt: inlineConfig?.salt ?? fileConfig?.salt ?? "",
    length: inlineConfig?.length ?? fileConfig?.length ?? DEFAULT_LENGTH,
    rules: inlineConfig?.rules ?? fileConfig?.rules ?? [],
  };
}
