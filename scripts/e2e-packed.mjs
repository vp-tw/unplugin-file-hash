import { spawnSync } from "node:child_process";
import {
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
const PNPM_VERSION = "11.2.2";
const VITE_VERSION = "7.3.6";
const ROLLUP_VERSION = "4.62.3";

const entrySource = `import { FILE_HASH, fileHash } from "${PACKAGE_NAME}";
import { ruleValues } from "./rule/value.ts";

export const entry = {
  file: FILE_HASH,
  call: fileHash({ salt: "call", length: 13 }, "entry"),
  baseCall: fileHash({ length: 13 }, "entry"),
  ruleValues,
};
`;

const ruleSource = `import { FILE_HASH, fileHash } from "${PACKAGE_NAME}";

export const ruleValues = [FILE_HASH, fileHash("rule")];
`;

const configSource = `import { defineConfig } from "${PACKAGE_NAME}/config";

export default defineConfig({
  root: ".",
  salt: "e2e-config",
  length: 10,
  rules: [{ include: "src/rule/**", salt: "e2e-rule", length: 12 }],
});
`;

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

function runPnpmCaptured(cwd, args) {
  return runCaptured("corepack", ["pnpm", ...args], cwd);
}

function write(cwd, relativePath, content) {
  const target = join(cwd, relativePath);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}

function createConsumer(workspace, name, type = "module") {
  const root = mkdtempSync(join(workspace, `${name}-`));
  write(
    root,
    "package.json",
    `${JSON.stringify(
      {
        name: `packed-${name}`,
        version: "1.0.0",
        private: true,
        type,
        packageManager: `pnpm@${PNPM_VERSION}`,
      },
      null,
      2,
    )}\n`,
  );
  // Keep the fixture's package-manager policy explicit so Corepack selects the
  // same pnpm release used by the package under test.
  write(root, "pnpm-workspace.yaml", "allowBuilds:\n  esbuild: true\n");
  return root;
}

function installConsumer(root, tarball, tools) {
  runPnpm(root, ["add", "--save-dev", tarball]);
  for (const tool of tools) runPnpm(root, ["add", "--save-dev", tool]);
  // Exercise a clean lockfile install after adding the packed dependency.
  runPnpm(root, ["install"]);
}

function writeFixture(root) {
  write(root, "src/entry.ts", entrySource);
  write(root, "src/rule/value.ts", ruleSource);
  write(root, "file-hash.config.ts", configSource);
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
  for (const forbidden of [PACKAGE_NAME, "was not transformed", "fileHash("]) {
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
    typeof value.call !== "string" ||
    typeof value.baseCall !== "string" ||
    !Array.isArray(value.ruleValues)
  ) {
    throw new Error(`${label} did not export the expected entry object`);
  }
  if (
    value.file.length !== 10 ||
    value.call.length !== 13 ||
    value.baseCall.length !== 13
  ) {
    throw new Error(`${label} did not apply config/call lengths`);
  }
  if (value.call === value.baseCall) {
    throw new Error(`${label} did not apply the call salt override`);
  }
  if (
    value.ruleValues.length !== 2 ||
    value.ruleValues.some(
      (item) => typeof item !== "string" || item.length !== 12,
    )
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
  const root = createConsumer(workspace, "vite-esm");
  writeFixture(root);
  write(
    root,
    "vite.config.mjs",
    `import FileHash from "${PACKAGE_NAME}/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [FileHash()],
  build: {
    lib: { entry: "src/entry.ts", formats: ["es"], fileName: "index" },
    outDir: "dist",
    emptyOutDir: true,
  },
});
`,
  );
  installConsumer(root, tarball, [`vite@${VITE_VERSION}`]);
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
  writeFixture(root);
  write(
    root,
    "rollup.config.mjs",
    `import FileHash from "${PACKAGE_NAME}/rollup";

export default {
  input: "src/entry.ts",
  plugins: [FileHash()],
  output: { dir: "dist", format: "es", entryFileNames: "index.mjs" },
};
`,
  );
  installConsumer(root, tarball, [`rollup@${ROLLUP_VERSION}`]);
  runPnpm(root, ["exec", "rollup", "--config"]);
  const output = findOutput(join(root, "dist"), ".mjs");
  const code = collectBundleCode(join(root, "dist"));
  assertBundle(root, code, "Rollup ESM");
  const loaded = await import(`${pathToFileURL(output).href}?e2e=rollup-esm`);
  assertEntry(loaded.entry, "Rollup ESM");
  return loaded.entry;
}

function buildRollupCjs(workspace, tarball) {
  const root = createConsumer(workspace, "rollup-cjs", "commonjs");
  writeFixture(root);
  write(
    root,
    "rollup.config.cjs",
    `const FileHash = require("${PACKAGE_NAME}/rollup");

module.exports = {
  input: "src/entry.ts",
  plugins: [FileHash()],
  output: { dir: "dist", format: "cjs", entryFileNames: "index.cjs" },
};
`,
  );
  installConsumer(root, tarball, [`rollup@${ROLLUP_VERSION}`]);
  runPnpm(root, ["exec", "rollup", "--config", "rollup.config.cjs"]);
  const output = findOutput(join(root, "dist"), ".cjs");
  const code = collectBundleCode(join(root, "dist"));
  assertBundle(root, code, "Rollup CJS");
  const loaded = createRequire(import.meta.url)(output);
  assertEntry(loaded.entry, "Rollup CJS");
  return loaded.entry;
}

function assertMissingPluginFailure(workspace, tarball) {
  const root = createConsumer(workspace, "missing-plugin");
  write(
    root,
    "missing.mjs",
    `import { fileHash } from "${PACKAGE_NAME}";
console.log(fileHash("missing"));
`,
  );
  installConsumer(root, tarball, []);
  const result = runCaptured(process.execPath, ["missing.mjs"], root);
  if (result.status === 0 || !/was not transformed/i.test(result.output)) {
    throw new Error(
      "Missing-plugin consumer did not fail with the runtime guard",
    );
  }
}

function assertDynamicArgumentFailure(workspace, tarball) {
  const root = createConsumer(workspace, "dynamic-argument");
  write(
    root,
    "src/entry.ts",
    `import { fileHash } from "${PACKAGE_NAME}";
const key = "dynamic";
export const value = fileHash(key);
`,
  );
  write(
    root,
    "rollup.config.mjs",
    `import FileHash from "${PACKAGE_NAME}/rollup";

export default {
  input: "src/entry.ts",
  plugins: [FileHash()],
  output: { file: "dist/index.mjs", format: "es" },
};
`,
  );
  installConsumer(root, tarball, [`rollup@${ROLLUP_VERSION}`]);
  const result = runPnpmCaptured(root, ["exec", "rollup", "--config"]);
  if (
    result.status === 0 ||
    !/static literals|static properties/i.test(result.output)
  ) {
    throw new Error("Dynamic-argument consumer did not fail at build time");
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
    assertDynamicArgumentFailure(workspace, tarball);
    success = true;
    console.log(
      "Packed tarball E2E passed: Vite ESM, Rollup ESM/CJS, runtime guard, and static-argument failure.",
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
