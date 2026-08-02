import { existsSync, realpathSync, statSync } from "node:fs";
import { extname, isAbsolute, join, resolve } from "node:path";

import { loadConfig } from "unconfig";

import { CONFIG_BASENAME, CONFIG_EXTENSIONS } from "../core/constants.js";
import { assertHashLength, assertSalt } from "../core/create-hash.js";
import { mergeConfig } from "./merge-config.js";
import { prepareRules } from "./prepare-rules.js";
import { resolveFileSettings } from "./resolve-file-settings.js";
import type {
  FileHashConfig,
  FileHashPluginOptions,
  NormalizedConfig,
} from "./types.js";
import {
  assertConfigFileObject,
  validatePluginOptions,
} from "./validate-config.js";

function configError(message: string): Error {
  return new Error(`[${"@vp-tw/unplugin-file-hash"}] ${message}`);
}

function ensureDirectory(pathValue: string, label: string): string {
  if (!existsSync(pathValue)) {
    throw configError(`${label} does not exist: ${pathValue}`);
  }
  let realPath: string;
  try {
    realPath = realpathSync.native(pathValue);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw configError(`${label} could not be resolved: ${reason}`);
  }
  if (!statSync(realPath).isDirectory()) {
    throw configError(`${label} is not a directory: ${pathValue}`);
  }
  return realPath;
}

function hasExplicitExtension(configFile: string): boolean {
  // The documented default basename itself contains a dot but is still a
  // basename search target. Other dotted names are explicit paths, even when
  // the extension is not one of the supported config loaders.
  return configFile !== CONFIG_BASENAME && extname(configFile).length > 0;
}

function resolveConfigTarget(
  cwd: string,
  configFile: string | false | undefined,
): string | undefined {
  if (configFile === false) {
    return undefined;
  }

  const requested = configFile ?? CONFIG_BASENAME;
  if (requested.length === 0) {
    throw configError("configFile must be a non-empty string or false");
  }

  const pathValue = isAbsolute(requested) ? requested : resolve(cwd, requested);
  if (hasExplicitExtension(requested)) {
    if (!existsSync(pathValue)) {
      if (configFile !== undefined) {
        throw configError(`Explicit config file does not exist: ${pathValue}`);
      }
      return undefined;
    }
    return pathValue;
  }

  for (const extension of CONFIG_EXTENSIONS) {
    const candidate = `${pathValue}.${extension}`;
    if (existsSync(candidate)) {
      return candidate;
    }
  }

  if (configFile !== undefined) {
    throw configError(`Explicit config file does not exist: ${pathValue}`);
  }
  return undefined;
}

async function readConfigFile(filePath: string): Promise<FileHashConfig> {
  let loaded: Awaited<ReturnType<typeof loadConfig.async>>;
  try {
    loaded = await loadConfig.async<unknown>({
      cwd: resolve(filePath, ".."),
      sources: [{ files: filePath, extensions: [] }],
      merge: false,
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw configError(`Failed to load config file ${filePath}: ${reason}`);
  }

  if (loaded.sources.length === 0) {
    throw configError(`Explicit config file does not exist: ${filePath}`);
  }

  return assertConfigFileObject(loaded.config, filePath);
}

export async function resolvePluginConfig(
  rawOptions: FileHashPluginOptions | undefined,
): Promise<NormalizedConfig> {
  const options =
    rawOptions === undefined ? {} : validatePluginOptions(rawOptions);
  const cwd = ensureDirectory(options.cwd ?? process.cwd(), "cwd");
  const configPath = resolveConfigTarget(cwd, options.configFile);
  const fileConfig =
    configPath === undefined ? undefined : await readConfigFile(configPath);
  const merged = mergeConfig(fileConfig, options);
  const rootPath = ensureDirectory(
    isAbsolute(merged.root) ? merged.root : resolve(cwd, merged.root),
    "configured root",
  );
  // Force validation after field-level merge as a final runtime boundary.
  assertSalt(merged.salt);
  assertHashLength(merged.length);
  const rules = prepareRules(merged.rules);
  const normalized: NormalizedConfig = {
    cwd,
    root: rootPath,
    salt: merged.salt,
    length: merged.length,
    rules,
    resolveFileSettings: (id) =>
      resolveFileSettings(id, {
        salt: merged.salt,
        length: merged.length,
        rules,
      }),
  };
  return normalized;
}

export { resolveConfigTarget, readConfigFile };
