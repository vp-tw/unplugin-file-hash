---
"@vp-tw/unplugin-file-hash": patch
---

Declare the generated `FILE_HASH` constant at the position of the import it replaces instead of after the last import declaration in the module.

The previous anchor assumed every import precedes the rest of the module body. That stops holding once another plugin appends import declarations after the body, which the React Refresh footer of `@vitejs/plugin-react`, the style imports of `@vitejs/plugin-vue`, and the Svelte compiler output all do. The constant then landed below its own usages and the module threw `ReferenceError: Cannot access 'FILE_HASH' before initialization` on a Vite dev server, or evaluated to `undefined` in a production bundle whose bundler rewrote the declaration to `var`.
