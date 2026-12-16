# TypeScript runs with the strict index and optional-property checks

Status: Accepted

Date: 2026-12-15

## Context

`strict` alone lets two bug classes through. An index into an array or record is typed as always present, so an out-of-range read becomes a silent `undefined` at runtime. An optional property accepts an explicit `undefined` without saying so, so "absent" and "present but empty" blur. A baseline would hide exactly the bugs these flags exist to find.

## Decision

- Every tsconfig (`tsconfig.json`, `tsconfig.tests.json`, `tsconfig.node.json` and the four under `scripts/`) turns on `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride` and `noImplicitReturns`, and `pnpm verify` type-checks each one, including `vite.config.ts`.
- The code was fixed, not baselined. An index read either narrows (`if (!item) return`, `?.`) or names its fallback (`?? 0`, a default in destructuring), and loops prefer `entries()` or pairing over parallel indexing.
- An optional property that callers fill from a value that may be `undefined` is declared `?: T | undefined`: those types are React props or JSON sent to Rust, where an `undefined` field and a missing one mean the same thing. Properties no caller passes as `undefined` keep the exact `?: T`.

## Consequences

- A new unchecked index or an `undefined` passed into an exact optional property fails `tsc`.
- `*.tsbuildinfo` (written by the composite `tsconfig.node.json`) is ignored by git.

## Source

- `tsconfig.json`
- `scripts/verify.sh`
