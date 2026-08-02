import { SOURCE_PACKAGE } from "./core/constants.js";

const ERROR_MESSAGE =
  `${SOURCE_PACKAGE} was not transformed. ` +
  "Install and configure the matching Unplugin adapter.";

function throwMissingPlugin(): never {
  throw new Error(ERROR_MESSAGE);
}

export const FILE_HASH: string = throwMissingPlugin();
