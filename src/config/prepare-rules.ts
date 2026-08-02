import { createFilter } from "@rollup/pluginutils";

import type {
  FileHashFilterPattern,
  FileHashRule,
  PreparedRule,
} from "./types.js";

export function prepareRules(
  rules: readonly FileHashRule[],
): readonly PreparedRule[] {
  return rules.map((rule) => {
    const include: FileHashFilterPattern = rule.include;
    const exclude = rule.exclude;
    const filter = createFilter(include, exclude, { resolve: false });
    const prepared: PreparedRule = {
      include,
      exclude,
      salt: rule.salt,
      length: rule.length,
      filter: (id) => filter(id),
    };
    return prepared;
  });
}
