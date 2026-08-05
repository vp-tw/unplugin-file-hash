import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const PACKAGE_NAME = "@vp-tw/unplugin-file-hash";
const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const EXAMPLES_ROOT = join(PACKAGE_ROOT, "examples");

function commandText(command, args) {
  return [command, ...args].join(" ");
}

function run(command, args, cwd) {
  const result = spawnSync(command, args, {
    cwd,
    env: { ...process.env, COREPACK_ENABLE_PROJECT_SPEC: "1" },
    encoding: "utf8",
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(
      `${commandText(command, args)} failed with ${result.status}`,
    );
  }
  return result;
}

function runCaptured(command, args, cwd) {
  const result = spawnSync(command, args, {
    cwd,
    env: { ...process.env, COREPACK_ENABLE_PROJECT_SPEC: "1" },
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (result.error) throw result.error;
  return {
    status: result.status,
    output: `${result.stdout ?? ""}\n${result.stderr ?? ""}`,
  };
}

function runPnpm(cwd, args) {
  return run("corepack", ["pnpm", ...args], cwd);
}

function createConsumer(workspace, name) {
  const root = mkdtempSync(join(workspace, `${name}-`));

  const example = join(EXAMPLES_ROOT, name);
  if (!existsSync(example)) {
    throw new Error(`Checked-in example does not exist: ${example}`);
  }
  for (const entry of readdirSync(example, { withFileTypes: true })) {
    if (entry.name === "dist" || entry.name === "node_modules") continue;
    cpSync(join(example, entry.name), join(root, entry.name), {
      recursive: true,
    });
  }

  // Keep the fixture's package-manager policy explicit so Corepack selects the
  // same pnpm release used by the package under test.
  writeFileSync(
    join(root, "pnpm-workspace.yaml"),
    "allowBuilds:\n  esbuild: true\n",
  );
  return root;
}

function replaceWorkspaceDependency(root, tarball) {
  const manifestPath = join(root, "package.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  let replaced = false;
  for (const field of [
    "dependencies",
    "devDependencies",
    "optionalDependencies",
  ]) {
    const dependencies = manifest[field];
    if (dependencies?.[PACKAGE_NAME] === "workspace:*") {
      dependencies[PACKAGE_NAME] = tarball;
      replaced = true;
    }
  }
  if (!replaced) {
    throw new Error(
      `${manifestPath} must declare ${PACKAGE_NAME} as workspace:*`,
    );
  }
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
}

function installConsumer(root, tarball) {
  replaceWorkspaceDependency(root, tarball);
  // Install from the packed tarball, then verify the generated lockfile can be
  // replayed without changing the isolated consumer.
  runPnpm(root, ["install"]);
  runPnpm(root, ["install", "--frozen-lockfile"]);
  assertPackagedTypes(root);
}

// Every published entry point must ship its own declaration, and the adapters
// must reference unplugin's plugin aliases rather than inline third-party
// declarations. Inferring the adapter return types once pulled the whole of
// @types/estree into dist/rollup.d.mts, which ships a copy of Rollup's Plugin
// type that is detached from the consumer's own Rollup version.
const DECLARATION_SIZE_LIMIT = 4096;

const DECLARATION_EXPECTATIONS = [
  { entry: "runtime", contains: "declare const FILE_HASH: string" },
  { entry: "config", contains: "declare function defineConfig" },
  { entry: "vite", contains: 'unplugin"' },
  { entry: "rollup", contains: 'unplugin"' },
];

function assertPackagedTypes(root) {
  const base = join(root, "node_modules", PACKAGE_NAME, "dist");
  for (const { entry, contains } of DECLARATION_EXPECTATIONS) {
    for (const extension of ["d.mts", "d.cts"]) {
      const file = join(base, `${entry}.${extension}`);
      const declaration = readFileSync(file, "utf8");
      if (!declaration.includes(contains)) {
        throw new Error(
          `${entry}.${extension} does not contain ${JSON.stringify(contains)}`,
        );
      }
      if (declaration.length > DECLARATION_SIZE_LIMIT) {
        throw new Error(
          `${entry}.${extension} is ${declaration.length} bytes, which means it inlined third-party declarations`,
        );
      }
    }
  }
}

function collectBundleCode(directory) {
  const files = [];
  const visit = (current) => {
    if (!existsSync(current)) return;
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) visit(path);
      else if (/\.(?:c?m?js)$/.test(entry.name)) files.push(path);
    }
  };
  visit(directory);
  return files.map((path) => readFileSync(path, "utf8")).join("\n");
}

function assertBundle(root, code, label) {
  if (code.trim().length === 0)
    throw new Error(`${label} emitted no JavaScript`);
  for (const forbidden of [PACKAGE_NAME, "was not transformed", "fileHash"]) {
    if (code.includes(forbidden)) {
      throw new Error(`${label} still contains ${JSON.stringify(forbidden)}`);
    }
  }
  if (code.includes(root)) {
    throw new Error(`${label} leaked an absolute consumer path`);
  }
}

function assertEntry(value, label) {
  if (
    value === null ||
    typeof value !== "object" ||
    typeof value.file !== "string" ||
    typeof value.prefixed !== "string" ||
    !Array.isArray(value.ruleValues)
  ) {
    throw new Error(`${label} did not export the expected entry object`);
  }
  if (value.file.length !== 10 || value.prefixed !== `entry-${value.file}`) {
    throw new Error(`${label} did not apply the configured hash length`);
  }
  const ruleValue = value.ruleValues[0];
  if (
    value.ruleValues.length !== 1 ||
    typeof ruleValue !== "string" ||
    !ruleValue.startsWith("rule-") ||
    ruleValue.length !== 17
  ) {
    throw new Error(`${label} did not apply the matching rule length`);
  }
}

function findOutput(directory, extension) {
  const candidates = readdirSync(directory).filter(
    (entry) => entry.endsWith(extension) && !entry.endsWith(".map"),
  );
  const output = candidates[0];
  if (output === undefined) {
    throw new Error(`No ${extension} output found in ${directory}`);
  }
  return join(directory, output);
}

async function buildVite(workspace, tarball) {
  const root = createConsumer(workspace, "vite");
  installConsumer(root, tarball);
  runPnpm(root, ["exec", "vite", "build"]);
  const output = findOutput(join(root, "dist"), ".js");
  const code = collectBundleCode(join(root, "dist"));
  assertBundle(root, code, "Vite ESM");
  const loaded = await import(`${pathToFileURL(output).href}?e2e=vite`);
  assertEntry(loaded.entry, "Vite ESM");
  return loaded.entry;
}

async function buildRollupEsm(workspace, tarball) {
  const root = createConsumer(workspace, "rollup-esm");
  installConsumer(root, tarball);
  runPnpm(root, ["exec", "rollup", "--config"]);
  const output = findOutput(join(root, "dist"), ".mjs");
  const code = collectBundleCode(join(root, "dist"));
  assertBundle(root, code, "Rollup ESM");
  const loaded = await import(`${pathToFileURL(output).href}?e2e=rollup-esm`);
  assertEntry(loaded.entry, "Rollup ESM");
  return loaded.entry;
}

function buildRollupCjs(workspace, tarball) {
  const root = createConsumer(workspace, "rollup-cjs");
  installConsumer(root, tarball);
  runPnpm(root, ["exec", "rollup", "--config", "rollup.config.cjs"]);
  const output = findOutput(join(root, "dist"), ".cjs");
  const code = collectBundleCode(join(root, "dist"));
  assertBundle(root, code, "Rollup CJS");
  const loaded = createRequire(import.meta.url)(output);
  assertEntry(loaded.entry, "Rollup CJS");
  return loaded.entry;
}

function assertMissingPluginFailure(workspace, tarball) {
  const root = createConsumer(workspace, "runtime-guard");
  installConsumer(root, tarball);
  const result = runCaptured(process.execPath, ["src/index.mjs"], root);
  if (result.status === 0 || !/was not transformed/i.test(result.output)) {
    throw new Error(
      "Missing-plugin consumer did not fail with the runtime guard",
    );
  }
}

function createTarball(workspace) {
  const packDirectory = join(workspace, "pack");
  mkdirSync(packDirectory, { recursive: true });
  runPnpm(PACKAGE_ROOT, ["pack", "--pack-destination", packDirectory]);
  const tarballs = readdirSync(packDirectory).filter((entry) =>
    entry.endsWith(".tgz"),
  );
  if (tarballs.length !== 1) {
    throw new Error(`Expected one package tarball, found ${tarballs.length}`);
  }
  return join(packDirectory, tarballs[0]);
}

async function main() {
  const workspace = mkdtempSync(
    join(tmpdir(), "unplugin-file-hash-packed-e2e-"),
  );
  let success = false;
  try {
    runPnpm(PACKAGE_ROOT, ["--version"]);
    const tarball = createTarball(workspace);
    const viteEntry = await buildVite(workspace, tarball);
    const rollupEsmEntry = await buildRollupEsm(workspace, tarball);
    const rollupCjsEntry = buildRollupCjs(workspace, tarball);
    const expected = JSON.stringify(viteEntry);
    if (
      JSON.stringify(rollupEsmEntry) !== expected ||
      JSON.stringify(rollupCjsEntry) !== expected
    ) {
      throw new Error("Vite and Rollup did not produce the same file identity");
    }
    assertMissingPluginFailure(workspace, tarball);
    success = true;
    console.log(
      "Packed tarball E2E passed: Vite ESM, Rollup ESM/CJS, runtime guard, published type declarations, and cross-adapter FILE_HASH identity.",
    );
  } finally {
    if (success) {
      rmSync(workspace, { recursive: true, force: true });
    } else {
      console.error(`Packed E2E fixtures retained at ${workspace}`);
    }
  }
}

await main();
