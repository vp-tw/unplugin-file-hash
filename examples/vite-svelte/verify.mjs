// Asserts that the generated constant is declared above its first usage in the
// dev transform and in the production bundle.
//
// Svelte is affected in both pipelines: the compiler emits import declarations
// after the module body, so a misplaced constant reaches the production bundle
// too, where a bundler that rewrites it to `var` yields `box-undefined` instead
// of an error.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { createServer } from "vite";

const ENTRY = "src/Box.svelte";
const root = dirname(fileURLToPath(import.meta.url));

function assertDeclaredFirst(code, label) {
  // The bundler may append a suffix to the identifier when it deconflicts
  // names, so the declared name is captured and reused for the reference scan.
  const declaration =
    /(?:const|let|var) (FILE_HASH[\w$]*)\s*=\s*"([A-Za-z0-9_-]+)"/.exec(code);
  if (declaration === null) {
    throw new Error(`${label}: no FILE_HASH declaration in the output`);
  }
  const declarationEnd = declaration.index + declaration[0].length;
  const references = [];
  const identifier = new RegExp(`\\b${declaration[1]}\\b`, "g");
  let match;
  while ((match = identifier.exec(code)) !== null) {
    if (match.index >= declaration.index && match.index <= declarationEnd)
      continue;
    references.push(match.index);
  }
  if (references.length === 0) {
    throw new Error(`${label}: no FILE_HASH reference left in the output`);
  }
  if (declaration.index > Math.min(...references)) {
    throw new Error(
      `${label}: FILE_HASH is declared below its first usage (temporal dead zone)`,
    );
  }
  return declaration[2];
}

const server = await createServer({
  root,
  logLevel: "silent",
  server: { middlewareMode: true, watch: null },
  // Only one module is transformed here, so dependency prebundling would just
  // leave work in flight when the server closes.
  optimizeDeps: { noDiscovery: true, include: [] },
});
let devHash;
try {
  const result = await server.environments.client.transformRequest(`/${ENTRY}`);
  if (result === null)
    throw new Error(`dev transform returned nothing for ${ENTRY}`);
  devHash = assertDeclaredFirst(result.code, "dev transform");
} finally {
  await server.close();
}

const bundle = readFileSync(join(root, "dist", "index.js"), "utf8");
const buildHash = assertDeclaredFirst(bundle, "production bundle");
if (buildHash !== devHash) {
  throw new Error(
    `hash differs between pipelines: dev=${devHash} build=${buildHash}`,
  );
}

console.log(`vite-svelte example verified: FILE_HASH=${devHash}`);
