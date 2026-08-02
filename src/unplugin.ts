import { createUnplugin } from "unplugin";

import { resolvePluginConfig } from "./config/load-config.js";
import { SOURCE_PACKAGE } from "./core/constants.js";
import type { FileHashPluginOptions } from "./config/types.js";
import { transformModule } from "./transform/transform-module.js";

export const unplugin = createUnplugin<FileHashPluginOptions | undefined>(
  (rawOptions) => {
    const config = resolvePluginConfig(rawOptions);

    return {
      name: "vp-tw-unplugin-file-hash",
      enforce: "post",
      transform: async (code, id) => transformModule(code, id, { config }),
    };
  },
);

export { SOURCE_PACKAGE };
