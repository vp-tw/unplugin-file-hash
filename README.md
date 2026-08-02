# @vp-tw/unplugin-file-hash

`@vp-tw/unplugin-file-hash` replaces `FILE_HASH` and `fileHash()` calls with
deterministic strings during a Vite or Rollup build. The final consumer bundle
does not contain the hash implementation or the source API import.

```ts
import { FILE_HASH, fileHash } from "@vp-tw/unplugin-file-hash";

export const buttonClass = `button_${FILE_HASH}`;
export const enterName = `enter-${fileHash("keyframes", "enter")}`;
```

## Setup

```ts
// vite.config.ts
import FileHash from "@vp-tw/unplugin-file-hash/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [FileHash()],
});
```

For Rollup, import `@vp-tw/unplugin-file-hash/rollup` instead. Vite and Rollup
are the currently verified adapters; other Unplugin adapters are intentionally
deferred until they have a packed-consumer fixture and smoke evidence.

## Configuration

The plugin searches only the configured `cwd` (default `process.cwd()`) for the
first existing file in this order:

`file-hash.config.ts`, `.mts`, `.cts`, `.js`, `.mjs`, `.cjs`, `.json`.

```ts
// file-hash.config.ts
import { defineConfig } from "@vp-tw/unplugin-file-hash/config";

export default defineConfig({
  root: ".",
  salt: "my-app",
  length: 10,
  rules: [{ include: "src/legacy/**", salt: "legacy", length: 12 }],
});
```

Precedence is fixed: inline plugin options, config file, built-in defaults.
Rules are first-match-wins over the root-relative POSIX path. A matching rule
overrides only `salt` and `length`; call options override both for that call.
`root` defaults to `.`, `salt` to `''`, and `length` to `10` (valid range
`4..43`). `configFile: false` disables file loading; an explicitly named file
must exist. Config changes require restarting the development server.

## Static-only API

Arguments must be inline string, number, boolean, `null`, or a template literal
without expressions. Call options must be an inline object containing only
`salt` and `length`; spreads, computed keys, variables, and dynamic template
expressions fail the build with a source location.

The hash identity is the NFC-normalized POSIX path relative to the realpath of
`root`, plus the effective salt and parameters. Changing file contents does not
change a value; renaming or moving a file, changing `root`, salt, parameters,
or the hash schema does. `FILE_HASH === fileHash()` for each transformed file.

This is a file-scoped build identifier, not an instance ID. Append a runtime ID
yourself when per-render uniqueness is required. Hashes are not secrets and do
not provide authentication, authorization, or collision resistance guarantees.

## Development

```sh
pnpm install
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e:packed
```

The checked-in `.node-version` and `packageManager` fields pin Node `24.18.1`
and pnpm `11.2.2`; run commands through Corepack so the same toolchain is used
locally and in CI. Typechecking uses the native TypeScript `7.0.2` compiler,
while tsdown emits declarations with that same version.

`test:e2e:packed` builds a tarball, creates disposable consumer repositories,
installs that tarball through Corepack and pnpm, and verifies Vite ESM, Rollup
ESM, Rollup CommonJS, the missing-plugin runtime guard, static-argument errors,
and cross-adapter hash identity. This is intentionally separate from the fast
in-repository integration tests.

Release preparation uses Changesets:

```sh
pnpm changeset
pnpm release:status
pnpm release:version
```

The release workflow runs the packed checks and only publishes after an
explicitly approved GitHub Actions run. The package remains at `0.1.0` until a
changeset is intentionally consumed.

The package uses SHA-256 with unpadded Base64URL output and has no runtime hash
dependency in transformed consumer code.
