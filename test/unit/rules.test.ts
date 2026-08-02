import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { describe, expect, it } from "vitest";

import { resolvePluginConfig } from "../../src/config/load-config.js";

describe("rule resolution", () => {
  it("uses first-match-wins and excludes", async () => {
    const root = mkdtempSync(join(tmpdir(), "file-hash-rules-"));
    mkdirSync(join(root, "src"));
    const config = await resolvePluginConfig({
      cwd: root,
      configFile: false,
      salt: "top",
      length: 10,
      rules: [
        {
          include: "src/**",
          exclude: "src/generated/**",
          salt: "first",
          length: 11,
        },
        { include: "src/**", salt: "second", length: 12 },
      ],
    });
    expect(config.resolveFileSettings("src/a.ts")).toEqual({
      salt: "first",
      length: 11,
    });
    expect(config.resolveFileSettings("src/generated/a.ts")).toEqual({
      salt: "second",
      length: 12,
    });
    expect(config.resolveFileSettings("test/a.ts")).toEqual({
      salt: "top",
      length: 10,
    });
  });

  it("normalizes matching IDs independently from absolute roots", async () => {
    const root = mkdtempSync(join(tmpdir(), "file-hash-rules-"));
    mkdirSync(join(root, "src"));
    writeFileSync(join(root, "src", "x.ts"), "");
    const config = await resolvePluginConfig({
      cwd: root,
      configFile: false,
      rules: [{ include: "src/**/*.ts", salt: "src" }],
    });
    expect(config.resolveFileSettings("src/x.ts").salt).toBe("src");
  });
});
