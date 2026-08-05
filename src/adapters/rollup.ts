import type { RollupPlugin } from "unplugin";

import { unplugin } from "../unplugin.js";
import type { FileHashPluginOptions } from "../config/types.js";

// The return type is annotated with unplugin's own alias on purpose. Inferring
// it makes the declaration bundler inline Rollup's `Plugin` type, and with it
// the whole of @types/estree, into the published .d.ts.
const rollupPlugin: (
  options?: FileHashPluginOptions | undefined,
) => RollupPlugin | RollupPlugin[] = unplugin.rollup;

export default rollupPlugin;
