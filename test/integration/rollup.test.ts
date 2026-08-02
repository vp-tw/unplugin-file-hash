import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { describe, expect, it } from "vitest";
import { rollup } from "rollup";

import FileHash from "../../src/adapters/rollup.js";
import { createFileHash } from "../../src/core/create-hash.js";

describe("Rollup integration", () => {
  it("loads config and emits compile-time values", async () => {
    const root = mkdtempSync(join(tmpdir(), "file-hash-rollup-"));
    mkdirSync(join(root, "src"));
    const file = join(root, "src", "entry.ts");
    writeFileSync(
      join(root, "file-hash.config.json"),
      JSON.stringify({ salt: "cfg" }),
    );
    writeFileSync(
      file,
      "import { FILE_HASH, fileHash } from '@vp-tw/unplugin-file-hash'\n" +
        "export const values = [FILE_HASH, fileHash('entry')]\n",
    );
    const bundle = await rollup({
      input: file,
      plugins: [FileHash({ cwd: root, length: 16 })],
    });
    const generated = await bundle.generate({ format: "es" });
    const code = generated.output[0]?.code ?? "";
    expect(code).toContain(createFileHash("src/entry.ts", "cfg", [], 16));
    expect(code).toContain(
      createFileHash("src/entry.ts", "cfg", ["entry"], 16),
    );
    expect(code).toMatch(/values/);
    expect(code).toMatch(/\"[A-Za-z0-9_-]{16}\"/);
    expect(code).not.toContain("@vp-tw/unplugin-file-hash");
    expect(code).not.toContain("fileHash(");
    expect(code).not.toContain("was not transformed");
    expect(code).not.toContain(root);
  });
});
