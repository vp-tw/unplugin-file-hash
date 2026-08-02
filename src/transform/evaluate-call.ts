import type { NodePath } from "@babel/traverse";
import type {
  CallExpression,
  Expression,
  ObjectExpression,
  ObjectProperty,
} from "@babel/types";
import { isExpression } from "@babel/types";

import {
  assertHashLength,
  assertSalt,
  assertFileHashParameter,
} from "../core/create-hash.js";
import { SOURCE_PACKAGE } from "../core/constants.js";
import type { FileHashCallOptions, FileHashParameter } from "../core/types.js";

export interface EvaluatedCall {
  readonly options: FileHashCallOptions;
  readonly parameters: readonly FileHashParameter[];
}

function location(path: NodePath<CallExpression>, id: string): string {
  const start = path.node.loc?.start;
  return start === undefined ? id : `${id}:${start.line}:${start.column + 1}`;
}

function fail(
  path: NodePath<CallExpression>,
  id: string,
  message: string,
): never {
  throw new Error(
    `[${SOURCE_PACKAGE}] ${message}\n\nFile:\n  ${location(path, id)}`,
  );
}

function staticLiteral(
  value: Expression,
  path: NodePath<CallExpression>,
  id: string,
  label: string,
): FileHashParameter {
  if (value.type === "StringLiteral") return value.value;
  if (value.type === "BooleanLiteral") return value.value;
  if (value.type === "NullLiteral") return null;
  if (value.type === "NumericLiteral") {
    try {
      return assertFileHashParameter(value.value, label);
    } catch {
      fail(path, id, `${label} must be a finite number.`);
    }
  }
  if (value.type === "TemplateLiteral" && value.expressions.length === 0) {
    return value.quasis[0]?.value.cooked ?? "";
  }
  if (
    value.type === "UnaryExpression" &&
    value.operator === "-" &&
    value.argument.type === "NumericLiteral" &&
    Number.isFinite(value.argument.value)
  ) {
    return assertFileHashParameter(-value.argument.value, label);
  }

  fail(
    path,
    id,
    `fileHash() only accepts inline static literals.\n\nUnsupported argument:\n  ${label}`,
  );
}

function propertyName(property: ObjectProperty): string | undefined {
  if (property.computed) return undefined;
  if (property.key.type === "Identifier") return property.key.name;
  if (property.key.type === "StringLiteral") return property.key.value;
  return undefined;
}

function evaluateOptions(
  object: ObjectExpression,
  path: NodePath<CallExpression>,
  id: string,
): FileHashCallOptions {
  const options: { salt?: string; length?: number } = {};
  const keys = new Set<string>();
  for (const property of object.properties) {
    if (property.type === "SpreadElement") {
      fail(path, id, "fileHash() options cannot contain a spread.");
    }
    if (property.type !== "ObjectProperty") {
      fail(path, id, "fileHash() options must contain only static properties.");
    }
    const key = propertyName(property);
    if (key === undefined) {
      fail(
        path,
        id,
        "fileHash() options cannot contain computed property keys.",
      );
    }
    if (keys.has(key)) {
      fail(path, id, `fileHash() options contain duplicate key "${key}".`);
    }
    keys.add(key);
    if (key !== "salt" && key !== "length") {
      fail(path, id, `fileHash() options contain unknown key "${key}".`);
    }
    const value = property.value;
    if (!isExpression(value)) {
      fail(path, id, `fileHash() option "${key}" must be a static literal.`);
    }
    if (value.type === "ObjectExpression" || value.type === "ArrayExpression") {
      fail(path, id, `fileHash() option "${key}" must be a static literal.`);
    }
    const literal = staticLiteral(value, path, id, `options.${key}`);
    if (key === "salt") {
      try {
        options.salt = assertSalt(literal, "call salt");
      } catch {
        fail(path, id, 'fileHash() option "salt" must be a string.');
      }
    } else {
      if (typeof literal !== "number") {
        fail(path, id, 'fileHash() option "length" must be an integer.');
      }
      try {
        options.length = assertHashLength(literal, "call length");
      } catch {
        fail(
          path,
          id,
          'fileHash() option "length" must be an integer between 4 and 43.',
        );
      }
    }
  }
  return options;
}

export function evaluateCall(
  path: NodePath<CallExpression>,
  id: string,
): EvaluatedCall {
  const args = path.node.arguments;
  let start = 0;
  let options: FileHashCallOptions = {};
  const first = args[0];
  if (first?.type === "ObjectExpression") {
    options = evaluateOptions(first, path, id);
    start = 1;
  }

  const parameters: FileHashParameter[] = [];
  for (let index = start; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === undefined || !isExpression(argument)) {
      fail(path, id, "fileHash() arguments must be inline static literals.");
    }
    parameters.push(staticLiteral(argument, path, id, `argument ${index + 1}`));
  }

  return { options, parameters };
}
