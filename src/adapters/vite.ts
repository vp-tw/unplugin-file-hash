import type { VitePlugin } from "unplugin";

import { unplugin } from "../unplugin.js";
import type { FileHashPluginOptions } from "../config/types.js";

// Annotated with unplugin's own alias for the same reason as the Rollup
// adapter: an inferred return type lets the declaration bundler inline the
// host bundler's plugin type into the published .d.ts.
const vitePlugin: (
  options?: FileHashPluginOptions | undefined,
) => VitePlugin | VitePlugin[] = unplugin.vite;

export default vitePlugin;
