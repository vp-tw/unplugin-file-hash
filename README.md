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

## Examples

The repository keeps runnable consumer examples under [`examples/`](./examples/):

- [`examples/vite`](./examples/vite) — Vite ESM with `FILE_HASH`, a semantic
  prefix, and a matching config rule.
- [`examples/rollup-esm`](./examples/rollup-esm) — Rollup ESM with the same
  file-scoped identity checks.
- [`examples/rollup-cjs`](./examples/rollup-cjs) — Rollup CommonJS using the
  CommonJS adapter entry point.
- [`examples/runtime-guard`](./examples/runtime-guard) — an expected-failure
  consumer that demonstrates the missing-adapter runtime guard.
- [`examples/vite-react`](./examples/vite-react) — Vite with
  `@vitejs/plugin-react`, checking the dev transform, the production bundle, the
  consumer-side declarations, and a Vitest run.
- [`examples/vite-vue`](./examples/vite-vue) — Vite with `@vitejs/plugin-vue`
  and a single-file component whose `<style>` block adds an import after the
  module body.
- [`examples/vite-svelte`](./examples/vite-svelte) — Vite with
  `@sveltejs/vite-plugin-svelte`, where the compiler adds imports after the
  module body in the production bundle as well.

Run a positive example from the repository root with `pnpm example:vite`,
`pnpm example:rollup-esm`, `pnpm example:rollup-cjs`, `pnpm example:vite-react`,
`pnpm example:vite-vue`, or `pnpm example:vite-svelte`.

The first four directories are also the source fixtures for the packed-consumer
E2E test: the test copies them into isolated temporary consumers and replaces
only their `workspace:*` package dependency with the package tarball. The three
framework examples verify the development transform, which `vite build` alone
does not cover, because a plugin that appends import declarations after the
module body only runs on a dev server for some frameworks.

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
pnpm verify
```

The checked-in `.node-version` and `packageManager` fields pin Node `24.18.1`
and pnpm `11.2.2`; run commands through Corepack so the same toolchain is used
locally and in CI. Typechecking uses the native TypeScript `7.0.2` compiler,
while tsdown emits declarations with that same version.

`pnpm verify` runs formatting, typechecking, linting, unit/integration tests,
the package build, all positive workspace examples, publint, AreTheTypesWrong,
and the packed-consumer E2E.
The packed E2E builds a tarball, copies the checked-in examples into isolated
temporary consumers, and verifies Vite ESM, Rollup ESM, Rollup CommonJS, the
missing-plugin runtime guard, the published type declarations, and
cross-adapter `FILE_HASH` identity. Temporary
directories are only execution sandboxes; the examples remain the readable
source of truth.

Release preparation uses Changesets:

```sh
pnpm changeset
pnpm release:status
pnpm release:version
```

The pre-push hook and CI run the full `pnpm verify` command, including packed
consumer E2E. Version changes remain explicit and are applied only when an
intentional changeset is consumed.

Releasing is automatic and gated by one human decision, merging the version PR:

1. Merging a pull request that carries a changeset makes the Version Packages
   workflow open or update a `chore: version packages` pull request.
2. Merging that pull request bumps the version and rewrites the changelog on
   `main`.
3. The release workflow reruns the package build, publint, and AreTheTypesWrong
   checks, publishes over OIDC, pushes a `vX.Y.Z` tag, and creates the GitHub
   release from that version's changelog section.

The release workflow runs on every push to `main` but does nothing unless the
version in `package.json` is missing from npm, so only a merged version PR
triggers a publish. It can also be dispatched manually to retry.

Changesets names its own tag after the package, because the root package is part
of the workspace; that tag is left unpushed so the tag history keeps a single
shape.

The package uses SHA-256 with unpadded Base64URL output and has no runtime hash
dependency in transformed consumer code.
