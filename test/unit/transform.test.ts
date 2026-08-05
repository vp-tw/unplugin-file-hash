import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { originalPositionFor, TraceMap } from "@jridgewell/trace-mapping";
import { describe, expect, it } from "vitest";

import { resolvePluginConfig } from "../../src/config/load-config.js";
import { transformModule } from "../../src/transform/transform-module.js";

function fixture(extension = ".tsx"): { root: string; file: string } {
  const root = mkdtempSync(join(tmpdir(), "file-hash-"));
  mkdirSync(join(root, "src"));
  const file = join(root, "src", `Button${extension}`);
  writeFileSync(file, "export const marker = true\n");
  return { root, file };
}

describe("transformModule", () => {
  it("injects FILE_HASH constants", async () => {
    const { root, file } = fixture();
    const config = resolvePluginConfig({ cwd: root, configFile: false });
    const result = await transformModule(
      `import { FILE_HASH as HASH } from '@vp-tw/unplugin-file-hash'\nexport const value = { HASH }\n`,
      file,
      { config },
    );
    expect(result).not.toBeNull();
    expect(result?.code).toContain('const HASH = "');
    expect(result?.code).not.toContain("from '@vp-tw/unplugin-file-hash'");
    expect(result?.map.toString()).toContain("src/Button.tsx");
  });

  it("rejects the removed fileHash import with a migration error", async () => {
    const { root, file } = fixture();
    const config = resolvePluginConfig({ cwd: root, configFile: false });
    await expect(
      transformModule(
        `import { fileHash } from '@vp-tw/unplugin-file-hash'\nexport const value = fileHash()\n`,
        file,
        { config },
      ),
    ).rejects.toThrow(/fileHash\(\) API was removed/);
  });

  it("rejects unsupported imports and CommonJS package references", async () => {
    const { root, file } = fixture();
    const config = resolvePluginConfig({ cwd: root, configFile: false });
    await expect(
      transformModule(
        `import FileHash from '@vp-tw/unplugin-file-hash'\nexport default FileHash\n`,
        file,
        { config },
      ),
    ).rejects.toThrow(/Default and namespace/);
    await expect(
      transformModule(
        `import FileHash = require('@vp-tw/unplugin-file-hash')\nexport = FileHash\n`,
        file,
        { config },
      ),
    ).rejects.toThrow(/CommonJS require/);
  });

  it("preserves type-only package imports", async () => {
    const { root, file } = fixture();
    const config = resolvePluginConfig({ cwd: root, configFile: false });
    const source =
      "import type { FileHashConfig } from '@vp-tw/unplugin-file-hash/config'\n" +
      "export type Value = FileHashConfig\n";
    const result = await transformModule(source, file, { config });
    expect(result).toBeNull();
  });

  it("removes a bare package import without retaining the runtime stub", async () => {
    const { root, file } = fixture();
    const config = resolvePluginConfig({ cwd: root, configFile: false });
    const result = await transformModule(
      "import '@vp-tw/unplugin-file-hash'\nexport const value = 1\n",
      file,
      { config },
    );
    expect(result?.code).not.toContain("@vp-tw/unplugin-file-hash");
  });

  it("supports JSX and export/object shorthand binding uses", async () => {
    const { root, file } = fixture();
    const config = resolvePluginConfig({ cwd: root, configFile: false });
    const result = await transformModule(
      "import { FILE_HASH as HASH } from '@vp-tw/unplugin-file-hash'\n" +
        "export { HASH }\n" +
        "export const object = { HASH }\n" +
        "export const element = <div data-hash={HASH} />\n",
      file,
      { config },
    );
    expect(result?.code).toContain("const HASH =");
    expect(result?.code).toContain("data-hash={HASH}");
    expect(result?.code).not.toContain("from '@vp-tw/unplugin-file-hash'");
  });

  it("declares the constant above its usage when imports follow the module body", async () => {
    const { root, file } = fixture();
    const config = resolvePluginConfig({ cwd: root, configFile: false });
    const result = await transformModule(
      "import { FILE_HASH } from '@vp-tw/unplugin-file-hash'\n" +
        "const seed = FILE_HASH\n" +
        "export const value = `box-${seed}`\n" +
        'import * as RefreshRuntime from "/@react-refresh"\n' +
        "export const runtime = typeof RefreshRuntime\n",
      file,
      { config },
    );
    const code = result?.code ?? "";
    expect(code).toContain('const FILE_HASH = "');
    expect(code.indexOf("const FILE_HASH =")).toBeLessThan(
      code.indexOf("const seed = FILE_HASH"),
    );
  });

  it("emits the constant at the offset the import occupied", async () => {
    const { root, file } = fixture();
    const config = resolvePluginConfig({ cwd: root, configFile: false });
    const source =
      "const before = 1\n" +
      "import { FILE_HASH } from '@vp-tw/unplugin-file-hash'\n" +
      "export const value = [before, FILE_HASH]\n";
    const result = await transformModule(source, file, { config });
    const code = result?.code ?? "";
    // The invariant the fix rests on: the constant replaces the import in
    // place, so it can never move below a statement that preceded the import.
    expect(code.indexOf("const FILE_HASH =")).toBe(
      source.indexOf("import { FILE_HASH }"),
    );
  });

  it("maps the generated constant back to the import it replaced", async () => {
    const { root, file } = fixture();
    const config = resolvePluginConfig({ cwd: root, configFile: false });
    const result = await transformModule(
      "const before = 1\n" +
        "import { FILE_HASH } from '@vp-tw/unplugin-file-hash'\n" +
        "export const value = [before, FILE_HASH]\n",
      file,
      { config },
    );
    const map = JSON.parse(result?.map.toString() ?? "{}");
    const consumer = new TraceMap(map);
    const code = result?.code ?? "";
    const line = code
      .slice(0, code.indexOf("const FILE_HASH ="))
      .split("\n").length;
    // The import sat on line 2 of the source, and that is where a debugger has
    // to land when it steps onto the generated constant.
    expect(originalPositionFor(consumer, { line, column: 0 }).line).toBe(2);
  });

  it("declares each alias at the import it came from", async () => {
    const { root, file } = fixture();
    const config = resolvePluginConfig({ cwd: root, configFile: false });
    const result = await transformModule(
      "import { FILE_HASH as FIRST, FILE_HASH as SECOND } from '@vp-tw/unplugin-file-hash'\n" +
        "const first = FIRST\n" +
        "import { FILE_HASH as THIRD } from '@vp-tw/unplugin-file-hash'\n" +
        "const third = THIRD\n" +
        "export const value = [first, SECOND, third]\n" +
        'import * as RefreshRuntime from "/@react-refresh"\n' +
        "export const runtime = typeof RefreshRuntime\n",
      file,
      { config },
    );
    const code = result?.code ?? "";
    for (const [name, usage] of [
      ["FIRST", "const first = FIRST"],
      ["THIRD", "const third = THIRD"],
    ]) {
      expect(code.indexOf(`const ${name} = "`)).toBeGreaterThanOrEqual(0);
      expect(code.indexOf(`const ${name} =`)).toBeLessThan(code.indexOf(usage));
    }
    expect(code.indexOf('const SECOND = "')).toBeLessThan(
      code.indexOf("first, SECOND"),
    );
  });

  it("keeps retained type specifiers next to the generated constant", async () => {
    const { root, file } = fixture();
    const config = resolvePluginConfig({ cwd: root, configFile: false });
    const result = await transformModule(
      "import { type FileHashConfig, FILE_HASH } from '@vp-tw/unplugin-file-hash'\n" +
        "const seed = FILE_HASH\n" +
        "export const value: FileHashConfig | string = seed\n" +
        'import * as RefreshRuntime from "/@react-refresh"\n' +
        "export const runtime = typeof RefreshRuntime\n",
      file,
      { config },
    );
    const code = result?.code ?? "";
    expect(code).toContain("import { type FileHashConfig } from");
    expect(code.indexOf("const FILE_HASH =")).toBeLessThan(
      code.indexOf("const seed = FILE_HASH"),
    );
  });

  it("keeps a leading directive above the generated constant", async () => {
    const { root, file } = fixture();
    const config = resolvePluginConfig({ cwd: root, configFile: false });
    const result = await transformModule(
      '"use client"\n' +
        "import { FILE_HASH } from '@vp-tw/unplugin-file-hash'\n" +
        "export const value = FILE_HASH\n",
      file,
      { config },
    );
    const code = result?.code ?? "";
    expect(code.indexOf('"use client"')).toBeLessThan(
      code.indexOf("const FILE_HASH ="),
    );
  });

  it("parses TypeScript-only angle-bracket assertions in .ts files", async () => {
    const { root, file } = fixture(".ts");
    const config = resolvePluginConfig({ cwd: root, configFile: false });
    const result = await transformModule(
      "import { FILE_HASH } from '@vp-tw/unplugin-file-hash'\n" +
        "const source = 'value'\n" +
        "const asserted = <string>source\n" +
        "export const value = [asserted, FILE_HASH]\n",
      file,
      { config },
    );
    expect(result?.code).toContain("<string>source");
    expect(result?.code).toContain('const FILE_HASH = "');
  });
});
