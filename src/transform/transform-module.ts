import MagicString from "magic-string";
import * as traverseNamespace from "@babel/traverse";
import type { NodePath, Scope } from "@babel/traverse";
import type {
  CallExpression,
  ExportAllDeclaration,
  ExportNamedDeclaration,
  File,
  ImportDeclaration,
  ImportSpecifier,
  Node,
} from "@babel/types";

import { createFileHash } from "../core/create-hash.js";
import { SOURCE_PACKAGE } from "../core/constants.js";
import { normalizeFileId } from "../core/normalize-file-id.js";
import type {
  FileHashPluginOptions,
  NormalizedConfig,
} from "../config/types.js";
import { parseModule } from "./parse.js";

// @babel/traverse is CommonJS. Depending on the host's ESM interop mode the
// default import is either the function itself or a namespace containing a
// second `default` function.
type TraverseFunction = typeof traverseNamespace.default;

function isTraverseFunction(value: unknown): value is TraverseFunction {
  return typeof value === "function";
}

function resolveTraverse(value: unknown): TraverseFunction {
  if (isTraverseFunction(value)) return value;
  if (typeof value === "object" && value !== null && "default" in value) {
    const nested = value.default;
    if (isTraverseFunction(nested)) return nested;
  }
  throw new Error(`[${SOURCE_PACKAGE}] Unable to load @babel/traverse.`);
}

const traverse = resolveTraverse(traverseNamespace.default);

interface ImportedBinding {
  readonly localName: string;
  readonly binding: ReturnType<Scope["getBinding"]>;
  readonly specifierPath: NodePath<ImportSpecifier>;
}

interface ImportPlan {
  readonly path: NodePath<ImportDeclaration>;
  readonly typeSpecifiers: readonly NodePath<ImportSpecifier>[];
  readonly valueLocalNames: readonly string[];
  readonly preserveDeclaration: boolean;
}

export interface TransformContext {
  readonly config: Promise<NormalizedConfig>;
}

function isPackageSource(node: Node): node is Node & { value: string } {
  return node.type === "StringLiteral" && node.value === SOURCE_PACKAGE;
}

function sourceText(code: string, node: Node): string {
  if (node.start === null || node.end === null) return "";
  return code.slice(node.start, node.end);
}

function transformError(
  id: string,
  path: NodePath<Node> | undefined,
  message: string,
): Error {
  const start = path?.node.loc?.start;
  const location =
    start === undefined ? id : `${id}:${start.line}:${start.column + 1}`;
  return new Error(`[${SOURCE_PACKAGE}] ${message}\n\nFile:\n  ${location}`);
}

function importedName(specifier: ImportSpecifier): string {
  if (specifier.imported.type === "Identifier") return specifier.imported.name;
  return specifier.imported.value;
}

function bindingFor(
  scope: Scope,
  localName: string,
): ReturnType<Scope["getBinding"]> {
  return scope.getBinding(localName);
}

function validateUnsupportedReference(
  path: NodePath<CallExpression>,
  id: string,
): void {
  const callee = path.node.callee;
  if (callee.type === "Import") {
    throw transformError(
      id,
      path,
      `Dynamic import of ${SOURCE_PACKAGE} is not supported.`,
    );
  }
  if (
    callee.type === "Identifier" &&
    callee.name === "require" &&
    path.node.arguments[0]?.type === "StringLiteral" &&
    path.node.arguments[0].value === SOURCE_PACKAGE
  ) {
    throw transformError(
      id,
      path,
      `CommonJS require() of ${SOURCE_PACKAGE} is not supported.`,
    );
  }
}

function constantStatement(localName: string, hashValue: string): string {
  return `const ${localName} = ${hashValue};`;
}

/**
 * Replaces the package import with the generated constants at the position the
 * import occupied. Anchoring to that position keeps every constant above its
 * usages even when another plugin has appended import declarations after the
 * module body, which "after the last import" does not.
 *
 * Returns the local names that could not be emitted in place, so the caller can
 * fall back to the insertion point after the last import.
 */
function rewriteImport(
  code: string,
  string: MagicString,
  plan: ImportPlan,
  hashValue: string | undefined,
): readonly string[] {
  const declaration = plan.path.node;
  if (plan.preserveDeclaration) return [];
  if (
    typeof declaration.start !== "number" ||
    typeof declaration.end !== "number"
  ) {
    return plan.valueLocalNames;
  }

  const statements: string[] = [];
  if (plan.typeSpecifiers.length > 0) {
    const retained = plan.typeSpecifiers
      .map((specifier) => sourceText(code, specifier.node))
      .join(", ");
    const source = sourceText(code, declaration.source);
    statements.push(`import { ${retained} } from ${source};`);
  }
  if (hashValue !== undefined) {
    for (const localName of plan.valueLocalNames) {
      statements.push(constantStatement(localName, hashValue));
    }
  }

  if (statements.length === 0) {
    string.remove(declaration.start, declaration.end);
    return [];
  }
  string.overwrite(declaration.start, declaration.end, statements.join("\n"));
  return [];
}

function lastImportInsertionPoint(ast: File, code: string): number {
  let end = 0;
  for (const statement of ast.program.body) {
    if (
      statement.type === "ImportDeclaration" &&
      typeof statement.end === "number"
    ) {
      end = statement.end;
    }
  }
  if (end > 0) return end;
  for (const directive of ast.program.directives) {
    if (typeof directive.end === "number") end = directive.end;
  }
  // Keep a possible shebang/directive intact and place generated constants on
  // their own line. Babel's parser does not include the shebang in directives.
  return Math.min(end, code.length);
}

export async function transformModule(
  code: string,
  id: string,
  context: TransformContext,
): Promise<{
  code: string;
  map: ReturnType<MagicString["generateMap"]>;
} | null> {
  if (!code.includes(SOURCE_PACKAGE)) {
    return null;
  }

  let ast: File;
  try {
    ast = parseModule(code, id);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`[${SOURCE_PACKAGE}] Failed to parse ${id}: ${reason}`);
  }

  const imports: ImportPlan[] = [];
  const importedBindings: ImportedBinding[] = [];
  let hasExactPackageReference = false;
  let hasBarePackageImport = false;

  traverse(ast, {
    ImportDeclaration(path) {
      if (!isPackageSource(path.node.source)) return;
      hasExactPackageReference = true;
      if (path.node.specifiers.length === 0) hasBarePackageImport = true;
      const declarationTypeOnly = path.node.importKind === "type";
      const typeSpecifiers: NodePath<ImportSpecifier>[] = [];
      const valueLocalNames: string[] = [];
      for (const specifier of path.get("specifiers")) {
        if (
          specifier.isImportDefaultSpecifier() ||
          specifier.isImportNamespaceSpecifier()
        ) {
          if (!declarationTypeOnly) {
            throw transformError(
              id,
              specifier,
              `Default and namespace imports from ${SOURCE_PACKAGE} are not supported.`,
            );
          }
          continue;
        }
        if (!specifier.isImportSpecifier()) continue;
        const imported = importedName(specifier.node);
        if (imported === "fileHash") {
          throw transformError(
            id,
            specifier,
            "The fileHash() API was removed in v0.2. Use FILE_HASH with a readable semantic prefix and configure salt/length at the plugin level.",
          );
        }
        const typeOnly =
          declarationTypeOnly || specifier.node.importKind === "type";
        if (typeOnly) {
          typeSpecifiers.push(specifier);
          continue;
        }
        if (imported !== "FILE_HASH") {
          throw transformError(
            id,
            specifier,
            `Unsupported value import "${imported}" from ${SOURCE_PACKAGE}.`,
          );
        }
        const localName = specifier.node.local.name;
        valueLocalNames.push(localName);
        importedBindings.push({
          localName,
          binding: bindingFor(path.scope, localName),
          specifierPath: specifier,
        });
      }
      imports.push({
        path,
        typeSpecifiers,
        valueLocalNames,
        preserveDeclaration: declarationTypeOnly,
      });
    },
    ExportNamedDeclaration(path) {
      if (path.node.source?.value === SOURCE_PACKAGE) {
        hasExactPackageReference = true;
        throw transformError(
          id,
          path,
          `Re-export from ${SOURCE_PACKAGE} is not supported.`,
        );
      }
    },
    ExportAllDeclaration(path) {
      if (path.node.source.value === SOURCE_PACKAGE) {
        hasExactPackageReference = true;
        throw transformError(
          id,
          path,
          `Re-export from ${SOURCE_PACKAGE} is not supported.`,
        );
      }
    },
    TSImportEqualsDeclaration(path) {
      const reference = path.node.moduleReference;
      if (
        reference.type === "TSExternalModuleReference" &&
        reference.expression.type === "StringLiteral" &&
        reference.expression.value === SOURCE_PACKAGE
      ) {
        hasExactPackageReference = true;
        throw transformError(
          id,
          path,
          `CommonJS require() of ${SOURCE_PACKAGE} is not supported.`,
        );
      }
    },
    CallExpression(path) {
      if (
        path.node.callee.type === "Import" &&
        path.node.arguments[0]?.type === "StringLiteral" &&
        path.node.arguments[0].value === SOURCE_PACKAGE
      ) {
        hasExactPackageReference = true;
        validateUnsupportedReference(path, id);
      }
      if (
        path.node.callee.type === "Identifier" &&
        path.node.callee.name === "require" &&
        path.node.arguments[0]?.type === "StringLiteral" &&
        path.node.arguments[0].value === SOURCE_PACKAGE
      ) {
        hasExactPackageReference = true;
        validateUnsupportedReference(path, id);
      }
    },
  });

  if (!hasExactPackageReference) {
    return null;
  }

  if (importedBindings.length === 0) {
    if (hasBarePackageImport) {
      const string = new MagicString(code);
      for (const plan of imports) rewriteImport(code, string, plan, undefined);
      return {
        code: string.toString(),
        map: string.generateMap({
          source: id,
          includeContent: true,
          hires: true,
        }),
      };
    }
    return null;
  }

  const config = await context.config;
  const identity = normalizeFileId(id, {
    cwd: config.cwd,
    root: config.root,
    hasSourceApiReference: true,
  });
  if (identity.length === 0) return null;

  const string = new MagicString(code);

  for (const imported of importedBindings) {
    if (imported.binding === undefined) {
      throw transformError(
        id,
        imported.specifierPath,
        `Unable to resolve imported binding "${imported.localName}".`,
      );
    }
  }

  const settings = config.resolveFileSettings(identity);
  const hashValue = JSON.stringify(
    createFileHash(identity, settings.salt, [], settings.length),
  );

  const deferred = new Set<string>();
  for (const plan of imports) {
    for (const localName of rewriteImport(code, string, plan, hashValue)) {
      deferred.add(localName);
    }
  }

  if (deferred.size > 0) {
    const position = lastImportInsertionPoint(ast, code);
    const prefix = position > 0 && code[position - 1] !== "\n" ? "\n" : "";
    const constants = [...deferred]
      .map((localName) => constantStatement(localName, hashValue))
      .join("\n");
    string.appendLeft(position, `${prefix}${constants}\n`);
  }

  return {
    code: string.toString(),
    map: string.generateMap({ source: id, includeContent: true, hires: true }),
  };
}
