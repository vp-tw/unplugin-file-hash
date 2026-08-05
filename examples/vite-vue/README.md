# Vite + Vue example

A Vite library build of a Vue single-file component that reads `FILE_HASH` at
module scope, using `@vitejs/plugin-vue`.

On a dev server `@vitejs/plugin-vue` appends the `<style>` block import after
the compiled module body. A plugin that anchors generated code to the last
import in the module then emits the constant below its own usages, and the
module throws `ReferenceError: Cannot access 'FILE_HASH' before initialization`.
See [issue #4](https://github.com/vp-tw/unplugin-file-hash/issues/4).

Run it from the repository root:

```sh
pnpm example:vite-vue
```

`verify.mjs` checks the dev transform and the production bundle.
