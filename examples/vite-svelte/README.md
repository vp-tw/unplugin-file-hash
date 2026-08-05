# Vite + Svelte example

A Vite library build of a Svelte component that reads `FILE_HASH` at module
scope, using `@sveltejs/vite-plugin-svelte`.

The Svelte compiler emits import declarations after the module body, so a plugin
that anchors generated code to the last import in the module places the constant
below its own usages in the production bundle as well as in the dev transform.
A bundler that rewrites the declaration to `var` then produces `box-undefined`
with no error at all. See
[issue #4](https://github.com/vp-tw/unplugin-file-hash/issues/4).

Run it from the repository root:

```sh
pnpm example:vite-svelte
```

`verify.mjs` checks the dev transform and the production bundle.
