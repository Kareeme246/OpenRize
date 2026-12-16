# knip is the dead-code gate

Status: Accepted

Date: 2026-12-15

## Context

`tsc` with `noUnusedLocals` finds a dead local but not a dead export, an orphaned file or a dependency nothing uses. Those accumulate quietly, and four Node test files under `scripts/` had stopped being run by anything.

## Decision

- `knip` (exact version in `package.json`) runs in `pnpm verify` with `knip.json`: the entries are the webview entry points, the `scripts/*/cli.ts` tools, `scripts/*.mjs` and every test file; the project is `src/` (stylesheets included, so CSS imports count), `scripts/`, `tests/` and the root config files.
- An export only its own file uses is not exported. A symbol nothing uses is deleted.
- `ignoreDependencies` lists the two packages knip cannot see being used: `@biomejs/biome` and `@tauri-apps/cli` run only from shell scripts.
- `scripts/*.test.mjs` run in `pnpm verify` as `pnpm test:scripts`.
- Linter, formatter and type-checker versions are exact in `package.json` (`@biomejs/biome`, `typescript`, `knip`), and CI installs with `--frozen-lockfile`, so a version change is always a reviewed diff.

## Consequences

- A new unused export, file or dependency fails `pnpm verify`.
- The Rust side is not covered by knip; `cargo clippy -D warnings` reports dead Rust code.

## Source

- `knip.json`
- `scripts/verify.sh`
