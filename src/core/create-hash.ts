import { createHash } from "node:crypto";

import {
  HASH_SCHEMA_VERSION,
  MAX_LENGTH,
  MIN_LENGTH,
  SOURCE_PACKAGE,
} from "./constants.js";
import type { FileHashParameter, HashPayloadV1 } from "./types.js";

export function assertHashLength(value: unknown, label = "length"): number {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < MIN_LENGTH ||
    value > MAX_LENGTH
  ) {
    throw new TypeError(
      `[${SOURCE_PACKAGE}] ${label} must be an integer between ${MIN_LENGTH} and ${MAX_LENGTH}.`,
    );
  }

  return value;
}

export function assertSalt(value: unknown, label = "salt"): string {
  if (typeof value !== "string") {
    throw new TypeError(`[${SOURCE_PACKAGE}] ${label} must be a string.`);
  }

  return value;
}

export function assertFileHashParameter(
  value: unknown,
  label = "parameter",
): FileHashParameter {
  if (value === null) {
    return value;
  }

  if (typeof value === "string" || typeof value === "boolean") {
    return value;
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    // JSON.stringify canonicalizes -0 to 0, and the payload intentionally
    // uses JSON's canonical representation.
    return Object.is(value, -0) ? 0 : value;
  }

  throw new TypeError(
    `[${SOURCE_PACKAGE}] ${label} must be a string, finite number, boolean, or null.`,
  );
}

export function validateParameters(
  parameters: readonly unknown[],
): readonly FileHashParameter[] {
  return parameters.map((parameter, index) =>
    assertFileHashParameter(parameter, `parameter ${index + 1}`),
  );
}

export function serializePayload(
  relativePath: string,
  salt: string,
  parameters: readonly FileHashParameter[],
): string {
  const payload: HashPayloadV1 = [
    SOURCE_PACKAGE,
    HASH_SCHEMA_VERSION,
    relativePath,
    salt,
    parameters,
  ];
  return JSON.stringify(payload);
}

export function createFileHash(
  relativePath: string,
  salt: string,
  parameters: readonly unknown[] = [],
  length = 10,
): string {
  if (typeof relativePath !== "string" || relativePath.length === 0) {
    throw new TypeError(
      `[${SOURCE_PACKAGE}] relativePath must be a non-empty string.`,
    );
  }

  const checkedSalt = assertSalt(salt);
  const checkedLength = assertHashLength(length);
  const checkedParameters = validateParameters(parameters);
  const serialized = serializePayload(
    relativePath.normalize("NFC"),
    checkedSalt,
    checkedParameters,
  );

  return createHash("sha256")
    .update(serialized, "utf8")
    .digest("base64url")
    .slice(0, checkedLength);
}

export const createHashValue = createFileHash;
