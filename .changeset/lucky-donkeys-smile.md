---
"@vp-tw/unplugin-file-hash": patch
---

Annotate the Rollup adapter with unplugin's `RollupPlugin` alias so the published declaration references it instead of inlining Rollup's `Plugin` type. `dist/rollup.d.mts` went from 48,844 to 337 bytes, and consumers no longer receive a copy of `@types/estree` that is detached from their own Rollup version.
