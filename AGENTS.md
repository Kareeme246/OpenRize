OpenRize is a Tauri desktop app: a React + TypeScript frontend in `src/` and a Rust backend in `src-tauri/`.

- Before building a feature, ask the user whether it lives in `src-tauri` (Rust), `src` (React), or both.
- macOS is supported, Windows is experimental (CI-checked, released on demand), Linux is not yet.
- Every user-facing change bumps the patch version in the same PR and uses a Conventional Commit subject; see `RELEASING.md`.
- After a change to the shared foundation merges, record it for Klock (`../klock`) with the `sync-klock` skill.

## Guides

Read the guide before working in its area:

| Area | Guide |
| --- | --- |
| React frontend (`src/`) | `docs/guides/frontend.md` |
| Rust backend (`src-tauri/`), platform code, AI sidecar | `docs/guides/backend.md` |
| `rize` CLI, or a Tauri command it uses | `docs/guides/cli.md` |
| Invoices | `docs/guides/invoices.md` |
| CI workflows (`.github/`) | `docs/guides/ci.md` |
| Releasing | `RELEASING.md` |
| Why the code is the way it is | `docs/adr/README.md` |

## Verifying changes

Before calling a task done, run `pnpm fix`, then `pnpm verify` (Biome, `tsc`, skill and comment lints, `cargo fmt`,
`cargo clippy -D warnings`). Use these scripts, not ad hoc `biome`/`cargo` invocations. Do not run `cargo build`,
`cargo check` or `pnpm build` speculatively; build only to test release or bundle behavior.

Do not add test frameworks, CI workflows or git hooks: `pnpm verify` and the drive skills are the deliberate verification set.

To see a change in the real app use the `drive-app` skill (`drive-app-windows` on Windows). Never run
`pnpm tauri dev` directly for this, and do not write Playwright/WebDriver suites.

## Maintaining these files

`CLAUDE.md` only imports this file; edit `AGENTS.md`. Keep this file to what nearly every session needs. Area knowledge
goes in a guide under `docs/guides/` (add a row above for a new one), decisions in an ADR, and multi-step procedures in a
skill under `.agents/skills/`. Only write what an agent would get wrong without it and could not learn from the code;
point to the authoritative file instead of repeating it. Prune before appending.
