# Dependency features and versions avoid dead code and duplicate copies

Status: Accepted

Date: 2026-11-30

## Context

Several Cargo dependency choices in `src-tauri/Cargo.toml` and `src-tauri/core/Cargo.toml` look arbitrary but are deliberate:

- Cargo can confuse a library and a binary with the same name; this seems to be an issue only on Windows (rust-lang/cargo#8519).
- Releases ship a bare NSIS installer on Windows and an `.app.tar.gz` on macOS. `tauri-plugin-updater` pulls `tar` and `flate2` unconditionally on macOS; its `zip` feature only adds archive extraction the app never uses.
- Two app processes sharing `activity.db` each leave the other's open segment behind, and a segment left open runs a session forever.
- `user-idle3` subtracts two tick counts as `u32` on Windows and wraps when input lands between the reads.
- Every extra version of a Windows crate is another copy compiled into Windows builds.

## Decision

- The library is named `openrize_lib`, not `openrize`, so it cannot conflict with the binary.
- `tauri-plugin-updater` is used with `default-features = false` and only `rustls-tls` and `system-proxy`, with no `zip` feature.
- `tauri-plugin-single-instance` keeps one running copy of the app.
- `user-idle3` is a `cfg(not(windows))` dependency only. On Windows, `idle_ms` in `src-tauri/src/capture/windows.rs` reads `GetLastInputInfo` itself.
- Windows crates use the versions already in the dependency graph, so builds carry one copy of each: `windows` 0.61 (the version `tao` pulls in) and `windows-registry` 0.6 in both the app and `openrize-core`, `webview2-com` 0.38 in the app (the version `wry` uses, for the WebView2 process-failure event in `src/webview_recovery.rs`), and `widestring` 1 in `openrize-core` (the version `interprocess` uses).
- In `openrize-core`: `widestring` builds the named pipe security descriptor strings, `windows` compares the pipe peer's user with ours (`src-tauri/core/src/ipc/windows.rs`), and `windows-registry` reads the user `PATH` (`user_path.rs`).

## Consequences

- Bumping `windows`, `windows-registry`, `webview2-com` or `widestring` should follow what `tao`, the other dependencies and `interprocess` use, or Windows builds compile two copies.
- Enabling the updater's `zip` feature, or using `user-idle3` on Windows, reintroduces dead code or the idle wraparound.
- Removing the single-instance plugin allows two processes to fight over the same open segment.

## Source

- `src-tauri/Cargo.toml` - `[lib] name`
- `src-tauri/Cargo.toml` - `tauri-plugin-updater`
- `src-tauri/Cargo.toml` - `tauri-plugin-single-instance`
- `src-tauri/Cargo.toml` - `[target.'cfg(not(windows))'.dependencies]` (`user-idle3`)
- `src-tauri/Cargo.toml` - `[target.'cfg(windows)'.dependencies]`
- `src-tauri/core/Cargo.toml` - `widestring`
- `src-tauri/core/Cargo.toml` - `windows`
- `src-tauri/core/Cargo.toml` - `windows-registry`
