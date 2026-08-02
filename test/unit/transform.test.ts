import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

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
  it("replaces calls and injects FILE_HASH constants", async () => {
    const { root, file } = fixture();
    const config = resolvePluginConfig({ cwd: root, configFile: false });
    const result = await transformModule(
      `import { FILE_HASH as HASH, fileHash as hash } from '@vp-tw/unplugin-file-hash'\nexport const value = { HASH, other: hash('root') }\n`,
      file,
      { config },
    );
    expect(result).not.toBeNull();
    expect(result?.code).toContain('const HASH = "');
    expect(result?.code).toContain('other: "');
    expect(result?.code).not.toContain("hash(");
    expect(result?.code).not.toContain("from '@vp-tw/unplugin-file-hash'");
    expect(result?.map.toString()).toContain("src/Button.tsx");
  });

  it("preserves inner shadowed bindings", async () => {
    const { root, file } = fixture();
    const config = resolvePluginConfig({ cwd: root, configFile: false });
    const result = await transformModule(
      `import { fileHash } from '@vp-tw/unplugin-file-hash'\nexport function f(fileHash: () => string) { return fileHash() }\nexport const value = fileHash('outer')\n`,
      file,
      { config },
    );
    expect(result?.code).toContain("return fileHash()");
    expect(result?.code).not.toContain("from '@vp-tw/unplugin-file-hash'");
  });

  it("rejects dynamic arguments and unsupported imports", async () => {
    const { root, file } = fixture();
    const config = resolvePluginConfig({ cwd: root, configFile: false });
    await expect(
      transformModule(
        `import { fileHash } from '@vp-tw/unplugin-file-hash'\nconst value = 'x'\nfileHash(value)\n`,
        file,
        { config },
      ),
    ).rejects.toThrow(/static literals/);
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
      "import type { FileHashParameter } from '@vp-tw/unplugin-file-hash'\n" +
      "export type Value = FileHashParameter\n";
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

  it("parses TypeScript-only angle-bracket assertions in .ts files", async () => {
    const { root, file } = fixture(".ts");
    const config = resolvePluginConfig({ cwd: root, configFile: false });
    const result = await transformModule(
      "import { fileHash } from '@vp-tw/unplugin-file-hash'\n" +
        "const source = 'value'\n" +
        "const asserted = <string>source\n" +
        "export const value = [asserted, fileHash('typed')]\n",
      file,
      { config },
    );
    expect(result?.code).toContain("<string>source");
    expect(result?.code).not.toContain("fileHash(");
  });
});
