# Rollup CommonJS example

This example uses the CommonJS Rollup config and emits a CommonJS bundle.
`src/entry.ts` demonstrates `FILE_HASH` and a semantic `entry-` prefix, while
the checked-in config applies a different salt and length to `src/rule/**`.

Run it from the repository root:

```sh
pnpm example:rollup-cjs
```

The example is also the source fixture used by the packed-consumer E2E test.
