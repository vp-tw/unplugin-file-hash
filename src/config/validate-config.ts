import { SOURCE_PACKAGE } from "../core/constants.js";
import { assertHashLength, assertSalt } from "../core/create-hash.js";
import type {
  FileHashConfig,
  FileHashFilterPattern,
  FileHashPluginOptions,
  FileHashRule,
} from "./types.js";

const CONFIG_KEYS = new Set(["root", "salt", "length", "rules"]);
const PLUGIN_KEYS = new Set([...CONFIG_KEYS, "cwd", "configFile"]);
const RULE_KEYS = new Set(["include", "exclude", "salt", "length"]);

function sourceLabel(source: string): string {
  return source === "inline options" ? source : `config file ${source}`;
}

function fail(source: string, message: string): never {
  throw new TypeError(
    `[${SOURCE_PACKAGE}] Invalid ${sourceLabel(source)}: ${message}`,
  );
}

export function isPlainObject(
  value: unknown,
): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function assertNoCycles(
  value: unknown,
  source: string,
  seen = new WeakSet<object>(),
): void {
  if (typeof value !== "object" || value === null || value instanceof RegExp) {
    return;
  }

  if (seen.has(value)) {
    fail(source, "circular objects are not supported");
  }
  seen.add(value);

  if (Array.isArray(value)) {
    for (const item of value) {
      assertNoCycles(item, source, seen);
    }
  } else {
    for (const item of Object.values(value)) {
      assertNoCycles(item, source, seen);
    }
  }

  seen.delete(value);
}

function validatePattern(
  value: unknown,
  source: string,
  field: string,
): FileHashFilterPattern {
  if (typeof value === "string") {
    return value;
  }
  if (value instanceof RegExp) {
    return value;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) {
      fail(source, `${field} must not be an empty array`);
    }
    const patterns: Array<string | RegExp> = [];
    for (const [index, item] of value.entries()) {
      if (typeof item !== "string" && !(item instanceof RegExp)) {
        fail(source, `${field}[${index}] must be a string or RegExp`);
      }
      patterns.push(item);
    }
    return patterns;
  }

  fail(source, `${field} must be a string, RegExp, or non-empty array`);
}

function validateRule(
  value: unknown,
  source: string,
  index: number,
): FileHashRule {
  const label = `${source} rule ${index + 1}`;
  if (!isPlainObject(value)) {
    fail(label, "must be a plain object");
  }

  for (const key of Object.keys(value)) {
    if (!RULE_KEYS.has(key)) {
      fail(label, `unknown key "${key}"`);
    }
  }

  if (!("include" in value)) {
    fail(label, "include is required");
  }

  const include = validatePattern(value.include, label, "include");
  const exclude =
    value.exclude === undefined
      ? undefined
      : validatePattern(value.exclude, label, "exclude");

  const rawSalt = value.salt;
  if (rawSalt !== undefined && typeof rawSalt !== "string") {
    fail(label, "salt must be a string");
  }
  const rawLength = value.length;
  if (rawLength !== undefined) {
    try {
      assertHashLength(rawLength, "rule length");
    } catch (error) {
      fail(
        label,
        error instanceof Error
          ? error.message.replace(/^.*?\] /, "")
          : "length is invalid",
      );
    }
  }

  const rule: FileHashRule = { include };
  if (exclude !== undefined) rule.exclude = exclude;
  if (rawSalt !== undefined) rule.salt = rawSalt;
  if (rawLength !== undefined)
    rule.length = assertHashLength(rawLength, "rule length");
  return rule;
}

export function validateConfig(
  value: unknown,
  source = "inline options",
): FileHashConfig {
  if (!isPlainObject(value)) {
    fail(source, "must be a plain object");
  }
  assertNoCycles(value, source);

  for (const key of Object.keys(value)) {
    if (!CONFIG_KEYS.has(key)) {
      fail(source, `unknown key "${key}"`);
    }
  }

  if (
    value.root !== undefined &&
    (typeof value.root !== "string" || value.root.length === 0)
  ) {
    fail(source, "root must be a non-empty string");
  }
  const rawSalt = value.salt;
  if (rawSalt !== undefined) {
    let salt: string;
    try {
      salt = assertSalt(rawSalt);
    } catch (error) {
      fail(
        source,
        error instanceof Error
          ? error.message.replace(/^.*?\] /, "")
          : "salt must be a string",
      );
    }
  }
  const rawLength = value.length;
  if (rawLength !== undefined) {
    let length: number;
    try {
      length = assertHashLength(rawLength);
    } catch (error) {
      fail(
        source,
        error instanceof Error
          ? error.message.replace(/^.*?\] /, "")
          : "length is invalid",
      );
    }
  }
  if (value.rules !== undefined && !Array.isArray(value.rules)) {
    fail(source, "rules must be an array");
  }

  const config: FileHashConfig = {};
  if (value.root !== undefined) config.root = value.root;
  if (rawSalt !== undefined) config.salt = assertSalt(rawSalt);
  if (rawLength !== undefined) config.length = assertHashLength(rawLength);
  if (Array.isArray(value.rules)) {
    config.rules = value.rules.map((rule, index) =>
      validateRule(rule, source, index),
    );
  }
  return config;
}

export function validatePluginOptions(value: unknown): FileHashPluginOptions {
  if (!isPlainObject(value)) {
    fail("inline options", "must be a plain object");
  }
  assertNoCycles(value, "inline options");

  for (const key of Object.keys(value)) {
    if (!PLUGIN_KEYS.has(key)) {
      fail("inline options", `unknown key "${key}"`);
    }
  }

  const configInput: Record<string, unknown> = {};
  for (const key of CONFIG_KEYS) {
    if (key in value) configInput[key] = value[key];
  }
  const config = validateConfig(configInput, "inline options");
  if (
    value.cwd !== undefined &&
    (typeof value.cwd !== "string" || value.cwd.length === 0)
  ) {
    fail("inline options", "cwd must be a non-empty string");
  }
  if (
    value.configFile !== undefined &&
    value.configFile !== false &&
    (typeof value.configFile !== "string" || value.configFile.length === 0)
  ) {
    fail("inline options", "configFile must be false or a non-empty string");
  }

  const options: FileHashPluginOptions = { ...config };
  if (value.cwd !== undefined) options.cwd = value.cwd;
  if (value.configFile !== undefined) options.configFile = value.configFile;
  return options;
}

export function assertConfigFileObject(
  value: unknown,
  filePath: string,
): FileHashConfig {
  if (typeof value === "function") {
    fail(filePath, "function exports are not supported");
  }
  if (Array.isArray(value) || value === null) {
    fail(filePath, "must default-export a plain object");
  }
  return validateConfig(value, filePath);
}
