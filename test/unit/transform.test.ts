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
