# Backend (`src-tauri/`)

- Ground decisions in the [Tauri 2.11.5 docs](https://docs.rs/tauri/2.11.5/tauri) and the Rust documentation.
- A module with substantial OS-specific code keeps shared types in the parent file and picks one implementation file per platform, all exposing the same items (see `capture`, `login_item`, `energy`):

  ```rust
  #[cfg_attr(target_os = "macos", path = "capture/macos.rs")]
  #[cfg_attr(windows, path = "capture/windows.rs")]
  #[cfg_attr(not(any(target_os = "macos", windows)), path = "capture/unsupported.rs")]
  mod platform;
  ```

  A few lines of OS code stay inline under `#[cfg(target_os = "macos")]` / `#[cfg(windows)]`.
- Check Windows code from a Mac with the `x86_64-pc-windows-gnu` rustup target and Homebrew `mingw-w64`: in `src-tauri`, `CC_x86_64_pc_windows_gnu=x86_64-w64-mingw32-gcc cargo clippy --target x86_64-pc-windows-gnu --all-targets -- -D warnings`.
- `src-tauri/build.rs` compiles the Swift AI sidecar (`src-tauri/swift/`, `docs/adr/0028-ai-pipeline.md`), so every macOS Rust build needs Xcode 26+. Bump `protocolVersion` in `src-tauri/swift/Sources/openrize-ml/Entry.swift` and `PROTOCOL_VERSION` in `src-tauri/src/ai/sidecar.rs` together when the wire format changes.
- Changing a Tauri command that backs a `rize` CLI command updates `src-tauri/cli/COMMANDS.md` (see [cli.md](cli.md)).
