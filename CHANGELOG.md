# Changelog

## 0.2.3

### Patch Changes

- 69ec086: Ship the current README with the package. The published copy still described a manually dispatched release and did not mention the framework consumer examples added alongside the temporal dead zone fix. No change to the plugin itself.

## 0.2.2

### Patch Changes

- 48266ed: Declare the generated `FILE_HASH` constant at the position of the import it replaces instead of after the last import declaration in the module.

  The previous anchor assumed every import precedes the rest of the module body. That stops holding once another plugin appends import declarations after the body, which the React Refresh footer of `@vitejs/plugin-react`, the style imports of `@vitejs/plugin-vue`, and the Svelte compiler output all do. The constant then landed below its own usages and the module threw `ReferenceError: Cannot access 'FILE_HASH' before initialization` on a Vite dev server, or evaluated to `undefined` in a production bundle whose bundler rewrote the declaration to `var`.

- 48266ed: Annotate both adapters with unplugin's `VitePlugin` and `RollupPlugin` aliases so the published declarations reference them instead of inlining the host bundler's plugin type. `dist/rollup.d.mts` went from 48,844 to 337 bytes, because the inferred type had pulled in Rollup's `Plugin` type along with the whole of `@types/estree`.

  Consumers of `@vp-tw/unplugin-file-hash/rollup` now typecheck against their own installed Rollup types rather than against the copy that used to be embedded in the declaration. That is the point of the change, and it can surface a version mismatch that the embedded copy hid.

## 0.2.1

### Patch Changes

- 928b8dc: Add checked-in runnable consumer examples and automated verification for packed
  Vite and Rollup usage.

## 0.2.0

### Minor Changes

- Breaking pre-1.0 simplification: remove `fileHash()` and per-call options from
  the public API. Use `FILE_HASH` with a readable semantic prefix and configure
  salt and length at the plugin or config level.

## 0.1.0

- Initial package release with deterministic compile-time file hashes for Vite
  and Rollup.
