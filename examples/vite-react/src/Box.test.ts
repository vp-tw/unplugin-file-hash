import { expect, it } from "vitest";

import { boxClass } from "./Box.tsx";

// Vitest transforms the module through the same plugin pipeline and then
// evaluates it, so a constant declared below its usage throws here.
it("evaluates FILE_HASH at module scope", () => {
  expect(boxClass).toMatch(/^box-[A-Za-z0-9_-]{10}$/);
});
