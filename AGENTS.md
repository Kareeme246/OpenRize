OpenRize is a Tauri desktop app: a React + TypeScript frontend in `src/` and a Rust backend in `src-tauri/`.
Subsystem rules live in the nearest `AGENTS.md` below this one and load only when you work there.

- Before building a feature, ask the user whether it lives in `src-tauri` (Rust), `src` (React), or both.
- macOS is supported, Windows is experimental (CI-checked, released on demand), Linux is not yet.
- Every user-facing change bumps the patch version in the same PR and uses a Conventional Commit subject; see `RELEASING.md`.
- After a change to the shared foundation merges, record it for Klock (`../klock`) with the `sync-klock` skill.

## Verifying changes

Before calling a task done, run `pnpm fix`, then `pnpm verify` (Biome, `tsc`, skill and comment lints, `cargo fmt`,
`cargo clippy -D warnings`). Use these scripts, not ad hoc `biome`/`cargo` invocations. Do not run `cargo build`,
`cargo check` or `pnpm build` speculatively; build only to test release or bundle behavior.

Do not add test frameworks, CI workflows or git hooks: `pnpm verify` and the drive skills are the deliberate verification set.

To see a change in the real app use the `drive-app` skill (`drive-app-windows` on Windows). Never run
`pnpm tauri dev` directly for this, and do not write Playwright/WebDriver suites.

## Maintaining these files

Every `CLAUDE.md` only imports its sibling `AGENTS.md`; edit the `AGENTS.md`. Put a rule in the `AGENTS.md` of the
narrowest directory it applies to (add a `CLAUDE.md` containing `@AGENTS.md` next to a new one), and multi-step
procedures in a skill under `.agents/skills/`. Only add a line an agent would get wrong without it and could not
learn from the code; point to the authoritative file instead of repeating it. Prune before appending.
