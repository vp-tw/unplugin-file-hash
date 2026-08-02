import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";

import { describe, expect, it } from "vitest";

import { normalizeFileId } from "../../src/core/normalize-file-id.js";

describe("normalizeFileId", () => {
  it("strips queries/fragments and accepts file URLs", () => {
    const root = mkdtempSync(join(tmpdir(), "file-hash-path-"));
    mkdirSync(join(root, "src"));
    const file = join(root, "src", "x.ts");
    writeFileSync(file, "");
    const options = { cwd: root, root };
    expect(normalizeFileId(`${file}?used#x`, options)).toBe("src/x.ts");
    expect(normalizeFileId(`${pathToFileURL(file).href}?query`, options)).toBe(
      "src/x.ts",
    );
  });

  it("uses realpath identity for symlinked files and roots", () => {
    const parent = mkdtempSync(join(tmpdir(), "file-hash-path-"));
    const root = join(parent, "root");
    mkdirSync(root);
    const file = join(root, "x.ts");
    writeFileSync(file, "");
    const linkRoot = join(parent, "link-root");
    const linkFile = join(parent, "link-file.ts");
    symlinkSync(root, linkRoot, "dir");
    symlinkSync(file, linkFile);
    expect(normalizeFileId(linkFile, { cwd: parent, root: linkRoot })).toBe(
      "x.ts",
    );
  });

  it("rejects missing and outside-root files", () => {
    const root = mkdtempSync(join(tmpdir(), "file-hash-path-"));
    mkdirSync(join(root, "src"));
    const outside = join(root, "..", "outside.ts");
    writeFileSync(outside, "");
    expect(() =>
      normalizeFileId(join(root, "src", "missing.ts"), { cwd: root, root }),
    ).toThrow(/physical module does not exist/);
    expect(() =>
      normalizeFileId(outside, { cwd: root, root: join(root, "src") }),
    ).toThrow(/outside the configured root/);
  });
});
