import { FILE_HASH } from "@vp-tw/unplugin-file-hash";

import { ruleValues } from "./rule/value.ts";

export const entry = {
  file: FILE_HASH,
  prefixed: `entry-${FILE_HASH}`,
  ruleValues,
};
