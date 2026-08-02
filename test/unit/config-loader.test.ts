import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { describe, expect, it } from "vitest";

import { resolvePluginConfig } from "../../src/config/load-config.js";

describe("resolvePluginConfig", () => {
  it("loads the deterministic default config filename", async () => {
    const root = mkdtempSync(join(tmpdir(), "file-hash-config-"));
    mkdirSync(join(root, "src"));
    writeFileSync(
      join(root, "file-hash.config.ts"),
      "export default { salt: 'cfg', length: 12 }\n",
    );
    const config = await resolvePluginConfig({ cwd: root });
    expect(config.salt).toBe("cfg");
    expect(config.length).toBe(12);
  });

  it("allows inline values to clear file values", async () => {
    const root = mkdtempSync(join(tmpdir(), "file-hash-config-"));
    writeFileSync(
      join(root, "file-hash.config.json"),
      JSON.stringify({
        salt: "cfg",
        rules: [{ include: "src/**", salt: "rule" }],
      }),
    );
    const config = await resolvePluginConfig({
      cwd: root,
      salt: "",
      rules: [],
    });
    expect(config.salt).toBe("");
    expect(config.rules).toHaveLength(0);
  });

  it("uses the documented extension order", async () => {
    const root = mkdtempSync(join(tmpdir(), "file-hash-config-"));
    writeFileSync(
      join(root, "file-hash.config.js"),
      "module.exports = { salt: 'js' }\n",
    );
    writeFileSync(
      join(root, "file-hash.config.json"),
      JSON.stringify({ salt: "json" }),
    );
    const config = await resolvePluginConfig({ cwd: root });
    expect(config.salt).toBe("js");
  });

  it("requires explicitly named files", async () => {
    const root = mkdtempSync(join(tmpdir(), "file-hash-config-"));
    await expect(
      resolvePluginConfig({ cwd: root, configFile: "missing.json" }),
    ).rejects.toThrow(/Explicit config file does not exist/);
  });

  it("rejects function config exports instead of executing them", async () => {
    const root = mkdtempSync(join(tmpdir(), "file-hash-config-"));
    writeFileSync(
      join(root, "file-hash.config.ts"),
      "export default () => ({ salt: 'dynamic' })\n",
    );
    await expect(resolvePluginConfig({ cwd: root })).rejects.toThrow(
      /function exports are not supported/,
    );
  });
});
