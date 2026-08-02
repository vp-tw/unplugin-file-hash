import { parse, type ParserPlugin } from "@babel/parser";
import type { File } from "@babel/types";
import { extname } from "node:path";

import { stripModuleQueryAndFragment } from "../core/normalize-file-id.js";

export function parseModule(code: string, id: string): File {
  const plugins: ParserPlugin[] = [
    "decorators-legacy",
    "classProperties",
    "classPrivateProperties",
    "classPrivateMethods",
    "classStaticBlock",
    "dynamicImport",
    "topLevelAwait",
    "importMeta",
    "importAttributes",
    "explicitResourceManagement",
  ];
  const extension = extname(stripModuleQueryAndFragment(id)).toLowerCase();
  if ([".ts", ".tsx", ".mts", ".cts"].includes(extension)) {
    plugins.push("typescript");
  }
  if ([".jsx", ".tsx"].includes(extension)) {
    plugins.push("jsx");
  }

  return parse(code, {
    sourceType: "unambiguous",
    sourceFilename: id,
    errorRecovery: false,
    allowAwaitOutsideFunction: true,
    plugins,
  });
}
