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
import { evaluateCall, type EvaluatedCall } from "./evaluate-call.js";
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
  readonly kind: "FILE_HASH" | "fileHash";
  readonly localName: string;
  readonly binding: ReturnType<Scope["getBinding"]>;
  readonly specifierPath: NodePath<ImportSpecifier>;
}

interface ImportPlan {
  readonly path: NodePath<ImportDeclaration>;
  readonly valueSpecifiers: readonly NodePath<ImportSpecifier>[];
  readonly typeSpecifiers: readonly NodePath<ImportSpecifier>[];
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

function rewriteImport(
  code: string,
  string: MagicString,
  plan: ImportPlan,
): void {
  const declaration = plan.path.node;
  if (plan.preserveDeclaration) return;
  if (plan.typeSpecifiers.length === 0) {
    if (
      typeof declaration.start === "number" &&
      typeof declaration.end === "number"
    ) {
      string.remove(declaration.start, declaration.end);
    }
    return;
  }

  if (
    typeof declaration.start !== "number" ||
    typeof declaration.end !== "number"
  )
    return;
  const retained = plan.typeSpecifiers
    .map((specifier) => sourceText(code, specifier.node))
    .join(", ");
  const source = sourceText(code, declaration.source);
  string.overwrite(
    declaration.start,
    declaration.end,
    `import { ${retained} } from ${source};`,
  );
}

function callReplacement(
  identity: string,
  config: NormalizedConfig,
  evaluated: EvaluatedCall,
): string {
  const resolved = config.resolveFileSettings(identity);
  const salt = evaluated.options.salt ?? resolved.salt;
  const length = evaluated.options.length ?? resolved.length;
  return JSON.stringify(
    createFileHash(identity, salt, evaluated.parameters, length),
  );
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
      const valueSpecifiers: NodePath<ImportSpecifier>[] = [];
      const typeSpecifiers: NodePath<ImportSpecifier>[] = [];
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
        const typeOnly =
          declarationTypeOnly || specifier.node.importKind === "type";
        if (typeOnly) {
          typeSpecifiers.push(specifier);
          continue;
        }
        if (imported !== "FILE_HASH" && imported !== "fileHash") {
          throw transformError(
            id,
            specifier,
            `Unsupported value import "${imported}" from ${SOURCE_PACKAGE}.`,
          );
        }
        valueSpecifiers.push(specifier);
        const localName = specifier.node.local.name;
        importedBindings.push({
          kind: imported,
          localName,
          binding: bindingFor(path.scope, localName),
          specifierPath: specifier,
        });
      }
      imports.push({
        path,
        valueSpecifiers,
        typeSpecifiers,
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
      for (const plan of imports) rewriteImport(code, string, plan);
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
  const hashConstants = new Map<string, string>();
  const replacements: Array<{ path: NodePath<CallExpression>; value: string }> =
    [];

  for (const imported of importedBindings) {
    if (imported.binding === undefined) {
      throw transformError(
        id,
        imported.specifierPath,
        `Unable to resolve imported binding "${imported.localName}".`,
      );
    }
    if (imported.kind === "FILE_HASH") {
      hashConstants.set(
        imported.localName,
        JSON.stringify(
          createFileHash(
            identity,
            config.resolveFileSettings(identity).salt,
            [],
            config.resolveFileSettings(identity).length,
          ),
        ),
      );
      continue;
    }

    for (const reference of imported.binding.referencePaths) {
      const parent = reference.parentPath;
      if (
        parent?.isCallExpression() &&
        parent.node.callee === reference.node &&
        !parent.node.optional
      ) {
        const evaluated = evaluateCall(parent, id);
        replacements.push({
          path: parent,
          value: callReplacement(identity, config, evaluated),
        });
      } else {
        throw transformError(
          id,
          reference,
          `fileHash must be called directly with static literals.`,
        );
      }
    }
  }

  for (const replacement of replacements) {
    const start = replacement.path.node.start;
    const end = replacement.path.node.end;
    if (typeof start === "number" && typeof end === "number")
      string.overwrite(start, end, replacement.value);
  }

  for (const plan of imports) {
    rewriteImport(code, string, plan);
  }

  if (hashConstants.size > 0) {
    const position = lastImportInsertionPoint(ast, code);
    const prefix = position > 0 && code[position - 1] !== "\n" ? "\n" : "";
    const constants = [...hashConstants.entries()]
      .map(([name, value]) => `const ${name} = ${value};`)
      .join("\n");
    string.appendLeft(position, `${prefix}${constants}\n`);
  }

  return {
    code: string.toString(),
    map: string.generateMap({ source: id, includeContent: true, hires: true }),
  };
}
