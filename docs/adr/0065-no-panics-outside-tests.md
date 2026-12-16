# Rust code outside tests does not unwrap or expect

Status: Accepted

Date: 2026-12-15

## Context

`.unwrap()` and `.expect()` turn a recoverable error into a panic. In the app a panic on the main thread takes the whole tracker down, and with `panic = "abort"` in the release profile nothing is flushed. A review rule against them is easy to forget; a lint is not.

## Decision

- `src-tauri/Cargo.toml` sets `[workspace.lints.clippy]`: `unwrap_used` and `dbg_macro` and `todo` deny, `expect_used` warns. Every crate opts in with `[lints] workspace = true`, and `pnpm verify` runs clippy with `-D warnings`, so a warning fails the gate too.
- `src-tauri/clippy.toml` allows both in tests (`allow-unwrap-in-tests`, `allow-expect-in-tests`): a failing test should panic. Clippy only treats `#[test]` functions and items under a plain `#[cfg(test)]` as tests, so test modules are written `#[cfg(test)]` (with a separate `#[cfg(unix)]` when needed, never `cfg(all(test, ...))`), and fixture items in `cli/tests/` carry `#[cfg(test)]`.
- Errors propagate with `?`. Where an operation has no caller to report to, the code chooses a defined fallback instead of a panic:
  - Regexes built from literals are `crate::pattern::Pattern` statics: a pattern that fails to compile matches nothing, and the tests that exercise each pattern catch it.
  - `palette::pick` returns an empty colour if the bundled palette could not be parsed; its test pins the palette to the shared file.
  - `openrize_lib::run` prints the error and exits with status 1 if the Tauri app cannot be built.
- `build.rs` returns `Result` from `main`, so a failed sidecar build or download names its cause instead of panicking.

## Consequences

- A new `.unwrap()` or `.expect()` outside tests fails `pnpm verify`. Suppressing the lint with `#[allow]` is counted by the suppression ratchet.
- Thread spawns (`ai::worker::spawn`, `energy::spawn_sampler`) return `io::Result` and the app setup propagates a failure.

## Source

- `src-tauri/Cargo.toml` - `[workspace.lints.clippy]`
- `src-tauri/clippy.toml`
- `src-tauri/core/src/pattern.rs`
