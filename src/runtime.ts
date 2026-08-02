import { SOURCE_PACKAGE } from "./core/constants.js";
import type { FileHashCallOptions, FileHashParameter } from "./core/types.js";

const ERROR_MESSAGE =
  `${SOURCE_PACKAGE} was not transformed. ` +
  "Install and configure the matching Unplugin adapter.";

function throwMissingPlugin(): never {
  throw new Error(ERROR_MESSAGE);
}

export const FILE_HASH: string = throwMissingPlugin();

export function fileHash(...parameters: FileHashParameter[]): string;
export function fileHash(
  options: FileHashCallOptions,
  ...parameters: FileHashParameter[]
): string;
export function fileHash(..._arguments: readonly unknown[]): string {
  return throwMissingPlugin();
}

export type { FileHashCallOptions, FileHashParameter };
