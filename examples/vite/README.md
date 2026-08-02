# Vite example

This is a small Vite library build using the `@vp-tw/unplugin-file-hash/vite`
adapter. `src/entry.ts` demonstrates the file-scoped `FILE_HASH` value and a
semantic `entry-` prefix. `src/rule/value.ts` demonstrates a matching config
rule with its own salt and length.

Run it from the repository root:

```sh
pnpm example:vite
```

The same files are copied into the packed-consumer E2E test, so this example is
also a readable source fixture for verifying the published tarball.
