import { describe, expect, it } from "vitest";

import { createFileHash } from "../../src/core/create-hash.js";

describe("createFileHash", () => {
  it("keeps FILE_HASH vectors stable", () => {
    expect(createFileHash("src/components/Button.tsx", "", [], 10)).toBe(
      "b8UtyPXYSa",
    );
    expect(createFileHash("src/components/Button.tsx", "my-app", [], 10)).toBe(
      "olB8TTKLsx",
    );
    expect(
      createFileHash(
        "src/components/Button.tsx",
        "my-app",
        ["class", "root"],
        10,
      ),
    ).toBe("o_VlY4w1Q1");
    expect(
      createFileHash(
        "src/components/Button.tsx",
        "my-app",
        ["1", 1, true, null],
        16,
      ),
    ).toBe("ZExmHx1CGRgHqk_O");
    expect(createFileHash("src/components/Dialog.tsx", "my-app", [], 10)).toBe(
      "q7c7zzP5en",
    );
  });

  it("keeps schema-v1 empty parameters stable", () => {
    const omitted = createFileHash("src/components/Button.tsx", "my-app");
    const explicit = createFileHash("src/components/Button.tsx", "my-app", []);
    expect(explicit).toBe(omitted);
  });

  it("uses length as a prefix only", () => {
    const full = createFileHash("src/a.ts", "", [], 12);
    expect(createFileHash("src/a.ts", "", [], 8)).toBe(full.slice(0, 8));
  });

  it("rejects unsupported values and lengths", () => {
    expect(() => createFileHash("src/a.ts", "", [Number.NaN])).toThrow();
    expect(() => createFileHash("src/a.ts", "", [], 3)).toThrow();
    expect(() => createFileHash("src/a.ts", "", [], 44)).toThrow();
  });
});
