# Vite + React example

A Vite library build of a React component that reads `FILE_HASH` at module
scope, using `@vitejs/plugin-react`.

This example exists because `vite build` alone cannot catch a misplaced
constant. On a dev server `@vitejs/plugin-react` appends the React Refresh
footer, which contains import declarations, after the module body. A plugin that
anchors generated code to the last import in the module then emits the constant
below its own usages, and the module throws
`ReferenceError: Cannot access 'FILE_HASH' before initialization`. See
[issue #4](https://github.com/vp-tw/unplugin-file-hash/issues/4).

Run it from the repository root:

```sh
pnpm example:vite-react
```

`verify.mjs` checks the dev transform and the production bundle, and
`src/Box.test.ts` evaluates the module under Vitest, which uses the module
runner rather than the client transform.
