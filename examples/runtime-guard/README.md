# Runtime guard example (expected failure)

This consumer intentionally imports `FILE_HASH` without configuring a Vite or
Rollup adapter. Its checked-in config documents the project root but is not
loaded because no build adapter runs. Running the consumer must fail with the
package's runtime guard message:

```sh
pnpm example:runtime-guard
```

The command builds the package first, then runs the guard. Its non-zero exit is
expected. The packed-consumer E2E test runs this same source against the packed
tarball and asserts the guard message, rather than treating the failure as a
broken example.
