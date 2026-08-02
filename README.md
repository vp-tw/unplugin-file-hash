# @vp-tw/unplugin-file-hash

`@vp-tw/unplugin-file-hash` replaces `FILE_HASH` with one deterministic string
for the current source file during a Vite or Rollup build. The final consumer
bundle contains the string and no package import, runtime hash implementation,
or runtime fallback.

```ts
import { FILE_HASH } from "@vp-tw/unplugin-file-hash";

// FILE_HASH is a build-time string for this source file, not a content hash.
export const buttonClass = `button_${FILE_HASH}`;
export const enterName = `enter-${FILE_HASH}`;
```

Use a readable semantic prefix when one file needs values for multiple
purposes. `FILE_HASH` itself is the same value wherever it is referenced in
that source file.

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
overrides `salt` and `length` for matching files. `root` defaults to `.`,
`salt` to `''`, and `length` to `10` (valid range `4..43`).
`configFile: false` disables file loading; an explicitly named file must exist.
Config changes require restarting the development server.

## Hash identity

`FILE_HASH` is a file-scoped build identifier. Its identity is the
NFC-normalized POSIX path relative to the realpath of `root`, plus the effective
salt and hash schema. It is not derived from file contents:

- Editing a file without moving it does not change `FILE_HASH`.
- Renaming or moving a file, changing `root` or salt, or changing the hash
  schema changes it.
- Changing `length` changes the emitted string's length and prefix, but not the
  underlying path/salt/schema identity used to derive it.
- The value is not a secret and does not provide authentication,
  authorization, or collision-resistance guarantees.

## Migration from 0.1

Version `0.2` removes the `fileHash()` function and its per-call `salt` and
`length` options as a pre-1.0 API simplification. Replace parameterized calls
with `FILE_HASH` plus a readable semantic prefix, and move salt/length choices
to plugin or config-level settings.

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
ESM, Rollup CommonJS, the missing-plugin runtime guard, and cross-adapter
`FILE_HASH` identity. This is intentionally separate from the fast
in-repository integration tests.

Release preparation uses Changesets:

```sh
pnpm changeset
pnpm release:status
pnpm release:version
```

The release workflow runs the packed checks and only publishes after an
explicitly approved GitHub Actions run. Version changes remain explicit and
are applied only when an intentional changeset is consumed.

The package uses SHA-256 with unpadded Base64URL output and has no runtime hash
dependency in transformed consumer code.
