# Changelog

## 0.2.1

### Patch Changes

- 928b8dc: Add checked-in runnable consumer examples and automated verification for packed
  Vite and Rollup usage.

## 0.2.0

### Minor Changes

- Breaking pre-1.0 simplification: remove `fileHash()` and per-call options from
  the public API. Use `FILE_HASH` with a readable semantic prefix and configure
  salt and length at the plugin or config level.

## 0.1.0

- Initial package release with deterministic compile-time file hashes for Vite
  and Rollup.
