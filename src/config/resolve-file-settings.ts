import type { NormalizedConfig } from "./types.js";
import type { ResolvedFileSettings } from "../core/types.js";

export function resolveFileSettings(
  fileId: string,
  config: Pick<NormalizedConfig, "salt" | "length" | "rules">,
): ResolvedFileSettings {
  for (const rule of config.rules) {
    if (rule.filter(fileId)) {
      return {
        salt: rule.salt ?? config.salt,
        length: rule.length ?? config.length,
      };
    }
  }

  return {
    salt: config.salt,
    length: config.length,
  };
}
