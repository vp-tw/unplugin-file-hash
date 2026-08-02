import { existsSync, realpathSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  dirname,
  isAbsolute,
  normalize,
  relative,
  resolve,
  sep,
} from "node:path";

import { SOURCE_PACKAGE } from "./constants.js";

export interface NormalizeFileIdOptions {
  readonly cwd: string;
  readonly root: string;
  readonly hasSourceApiReference?: boolean;
}

function errorIdentity(moduleId: string, root: string, detail: string): Error {
  return new Error(
    `[${SOURCE_PACKAGE}] Cannot create a stable file identity.\n\n` +
      `Module:\n  ${moduleId}\n\nRoot:\n  ${root}\n\n${detail}`,
  );
}

export function stripModuleQueryAndFragment(moduleId: string): string {
  const queryIndex = moduleId.indexOf("?");
  const fragmentIndex = moduleId.indexOf("#");
  const indices = [queryIndex, fragmentIndex].filter((index) => index >= 0);
  const end = indices.length > 0 ? Math.min(...indices) : moduleId.length;
  return moduleId.slice(0, end);
}

function isVirtualModuleId(moduleId: string): boolean {
  return moduleId.startsWith("\0");
}

function toNativeModulePath(moduleId: string, cwd: string): string {
  if (moduleId.startsWith("file://")) {
    try {
      return fileURLToPath(moduleId);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw errorIdentity(moduleId, cwd, `The file URL is invalid: ${reason}`);
    }
  }

  if (isAbsolute(moduleId)) {
    return moduleId;
  }

  return resolve(cwd, moduleId);
}

function realpathOrThrow(
  pathValue: string,
  moduleId: string,
  root: string,
  kind: string,
): string {
  if (!existsSync(pathValue)) {
    throw errorIdentity(moduleId, root, `The ${kind} does not exist.`);
  }

  try {
    return realpathSync.native(pathValue);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw errorIdentity(
      moduleId,
      root,
      `The ${kind} could not be resolved: ${reason}`,
    );
  }
}

function isPathInside(root: string, target: string): boolean {
  const result = relative(root, target);
  return (
    result.length > 0 &&
    result !== ".." &&
    !result.startsWith(`..${sep}`) &&
    !isAbsolute(result)
  );
}

/**
 * Resolve a bundler ID to the NFC-normalized root-relative POSIX identity.
 * Physical paths are realpathed before comparison so symlink and checkout
 * aliases cannot create a second identity for the same file.
 */
export function normalizeFileId(
  rawModuleId: string,
  options: NormalizeFileIdOptions,
): string {
  if (typeof rawModuleId !== "string" || rawModuleId.length === 0) {
    throw errorIdentity(rawModuleId, options.root, "The module ID is empty.");
  }

  if (isVirtualModuleId(rawModuleId)) {
    if (options.hasSourceApiReference) {
      throw errorIdentity(
        rawModuleId,
        options.root,
        "Virtual modules containing the source API are not supported in v0.1.",
      );
    }

    return "";
  }

  const strippedId = stripModuleQueryAndFragment(rawModuleId);
  if (strippedId.length === 0) {
    throw errorIdentity(
      rawModuleId,
      options.root,
      "The module ID is empty after query normalization.",
    );
  }

  const configuredRoot = toNativeModulePath(options.root, options.cwd);
  const rootPath = realpathOrThrow(
    configuredRoot,
    rawModuleId,
    configuredRoot,
    "configured root",
  );
  let rootStats: ReturnType<typeof statSync>;
  try {
    rootStats = statSync(rootPath);
  } catch {
    throw errorIdentity(
      rawModuleId,
      rootPath,
      "The configured root could not be inspected.",
    );
  }
  if (!rootStats.isDirectory()) {
    throw errorIdentity(
      rawModuleId,
      rootPath,
      "The configured root is not a directory.",
    );
  }

  const nativeModulePath = toNativeModulePath(strippedId, options.cwd);
  const modulePath = realpathOrThrow(
    nativeModulePath,
    rawModuleId,
    rootPath,
    "physical module",
  );
  let moduleStats: ReturnType<typeof statSync>;
  try {
    moduleStats = statSync(modulePath);
  } catch {
    throw errorIdentity(
      rawModuleId,
      rootPath,
      "The physical module could not be inspected.",
    );
  }
  if (!moduleStats.isFile()) {
    throw errorIdentity(
      rawModuleId,
      rootPath,
      "The module ID must resolve to a file.",
    );
  }

  if (!isPathInside(rootPath, modulePath)) {
    throw errorIdentity(
      rawModuleId,
      rootPath,
      "The module is outside the configured root.",
    );
  }

  const identity = relative(rootPath, modulePath)
    .split(sep)
    .join("/")
    .normalize("NFC");

  if (
    identity.length === 0 ||
    identity === ".." ||
    identity.startsWith("../")
  ) {
    throw errorIdentity(
      rawModuleId,
      rootPath,
      "The module is outside the configured root.",
    );
  }

  return identity;
}

export function moduleDirectory(moduleId: string, cwd: string): string {
  const strippedId = stripModuleQueryAndFragment(moduleId);
  return dirname(toNativeModulePath(strippedId, cwd));
}
