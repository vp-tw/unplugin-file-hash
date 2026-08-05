import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { describe, expect, it } from "vitest";
import { build, createServer } from "vite";
import type { Plugin } from "vite";

import FileHash from "../../src/adapters/vite.js";
import { createFileHash } from "../../src/core/create-hash.js";

// Stands in for any plugin that appends import declarations after the module
// body: the React Refresh footer of @vitejs/plugin-react, the style imports of
// @vitejs/plugin-vue, and HMR runtimes in general.
function appendImportFooter(): Plugin {
  return {
    name: "test-append-import-footer",
    transform(code, id) {
      if (!id.endsWith("entry.ts")) return null;
      return `${code}\nimport * as footer from "./footer-dep.js"\nexport const footerMark = typeof footer\n`;
    },
  };
}

describe("Vite integration", () => {
  it("emits the same transformed source shape as Rollup", async () => {
    const root = mkdtempSync(join(tmpdir(), "file-hash-vite-"));
    mkdirSync(join(root, "src"));
    const file = join(root, "src", "entry.ts");
    writeFileSync(
      join(root, "file-hash.config.json"),
      JSON.stringify({ salt: "cfg" }),
    );
    writeFileSync(
      file,
      "import { FILE_HASH } from '@vp-tw/unplugin-file-hash'\n" +
        "export const values = [FILE_HASH]\n",
    );
    const result = await build({
      root,
      logLevel: "silent",
      plugins: [FileHash({ cwd: root, length: 16 })],
      build: {
        write: false,
        lib: { entry: file, formats: ["es"] },
      },
    });
    const output = Array.isArray(result) ? result[0] : result;
    const code = output?.output[0]?.code ?? "";
    expect(code).toContain(createFileHash("src/entry.ts", "cfg", [], 16));
    expect(code).toMatch(/values/);
    expect(code).toMatch(/\"[A-Za-z0-9_-]{16}\"/);
    expect(code).not.toContain("@vp-tw/unplugin-file-hash");
    expect(code).not.toContain("was not transformed");
    expect(code).not.toContain(root);
  });

  it("declares the constant above its usage in the dev transform", async () => {
    // The dev server resolves module ids through the real path, so a symlinked
    // temporary directory would never match the configured root.
    const root = realpathSync(
      mkdtempSync(join(tmpdir(), "file-hash-vite-dev-")),
    );
    mkdirSync(join(root, "src"));
    writeFileSync(join(root, "src", "footer-dep.js"), "export const dep = 1\n");
    writeFileSync(
      join(root, "src", "entry.ts"),
      "import { FILE_HASH } from '@vp-tw/unplugin-file-hash'\n" +
        "const seed = FILE_HASH\n" +
        "export const value = `box-${seed}`\n",
    );
    const server = await createServer({
      root,
      configFile: false,
      logLevel: "silent",
      server: { middlewareMode: true, watch: null },
      plugins: [appendImportFooter(), FileHash({ cwd: root, length: 16 })],
    });
    try {
      const result =
        await server.environments.client.transformRequest("/src/entry.ts");
      const code = result?.code ?? "";
      expect(code).toContain(createFileHash("src/entry.ts", "", [], 16));
      expect(code.indexOf("const FILE_HASH =")).toBeGreaterThanOrEqual(0);
      expect(code.indexOf("const FILE_HASH =")).toBeLessThan(
        code.indexOf("const seed = FILE_HASH"),
      );
    } finally {
      await server.close();
    }
  });

  it("injects the same hash in the module runner environment", async () => {
    const root = realpathSync(
      mkdtempSync(join(tmpdir(), "file-hash-vite-ssr-")),
    );
    mkdirSync(join(root, "src"));
    writeFileSync(
      join(root, "src", "entry.ts"),
      "import { FILE_HASH } from '@vp-tw/unplugin-file-hash'\n" +
        "const seed = FILE_HASH\n" +
        "export const value = `box-${seed}`\n",
    );
    const server = await createServer({
      root,
      configFile: false,
      logLevel: "silent",
      server: { middlewareMode: true, watch: null },
      plugins: [FileHash({ cwd: root, length: 16 })],
    });
    try {
      // Vitest and SSR both consume this environment rather than the client
      // transform, so the constant has to be injected there as well.
      const client =
        await server.environments.client.transformRequest("/src/entry.ts");
      const runner =
        await server.environments.ssr.transformRequest("/src/entry.ts");
      const hash = createFileHash("src/entry.ts", "", [], 16);
      expect(runner?.code).toContain(hash);
      expect(client?.code).toContain(hash);
    } finally {
      await server.close();
    }
  });
});
