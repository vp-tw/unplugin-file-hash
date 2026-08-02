# Rollup ESM example

This example uses the Rollup adapter to emit an ES module. `src/entry.ts`
demonstrates `FILE_HASH` and a semantic `entry-` prefix, while the checked-in
config applies a different salt and length to `src/rule/**`.

Run it from the repository root:

```sh
pnpm example:rollup-esm
```

The example is also the source fixture used by the packed-consumer E2E test.
