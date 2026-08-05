---
"@vp-tw/unplugin-file-hash": patch
---

Annotate both adapters with unplugin's `VitePlugin` and `RollupPlugin` aliases so the published declarations reference them instead of inlining the host bundler's plugin type. `dist/rollup.d.mts` went from 48,844 to 337 bytes, because the inferred type had pulled in Rollup's `Plugin` type along with the whole of `@types/estree`.

Consumers of `@vp-tw/unplugin-file-hash/rollup` now typecheck against their own installed Rollup types rather than against the copy that used to be embedded in the declaration. That is the point of the change, and it can surface a version mismatch that the embedded copy hid.
