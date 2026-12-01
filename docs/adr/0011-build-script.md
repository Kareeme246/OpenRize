# build.rs stages bundled binaries before tauri-build and copies only on change

Status: Accepted

Date: 2026-11-30

## Context

The app bundles several `externalBin` binaries (`openrize-ml` on macOS, `rize`, `llama-server`) plus the llama.cpp runtime libraries. `tauri_build::build()` copies each `externalBin` next to the app binary and fails if one is missing. tauri-build also watches the staged files, so touching one reruns the build script. Building the CLI from inside the app's build script can deadlock on Cargo's lock of the app's own target directory. On macOS, editing a binary's load commands voids its signature, and arm64 refuses to run an unsigned binary.

## Decision

- `main` in `src-tauri/build.rs` stages every bundled binary before calling `tauri_build::build()`. The Swift ML sidecar (`build_ml_sidecar`) is built only on macOS.
- `build_cli_sidecar` builds the `openrize-cli` package, not the Tauri application, into its own target directory (`OUT_DIR/cli-target`).
- Staged files are copied only when their bytes differ (`build_ml_sidecar`, `build_cli_sidecar`, `copy_if_changed`), so an identical binary does not trigger a rerun on every build.
- The llama runtime is restaged only when its stamp changes. The stamp includes `STAGE_REVISION`, which is bumped whenever the staging steps change so existing checkouts restage.
- Both platforms ship the committed `llama.cpp-LICENSE`, because the Windows archive has no MIT license text.
- On macOS, the runtime dylibs are copied into the target profile directory, since tauri-build copies only the `externalBin` next to the dev binary; the staged server finds them through its `@loader_path` rpath. For the bundle, which keeps the dylibs in `Contents/Frameworks` (`tauri.macos.conf.json`), `stage_llama_macos` adds an `@executable_path/../Frameworks` rpath with `install_name_tool` and then ad-hoc signs the server with `codesign`.

## Consequences

- A new bundled binary must be staged before `tauri_build::build()`.
- Replacing the compare-before-copy steps with plain copies makes every build rerun the script.
- Any change to how the runtime is staged needs a `STAGE_REVISION` bump, or existing checkouts keep the old layout.
- Any further edit to the server's load commands must be followed by re-signing.

## Source

- `src-tauri/build.rs` - `main` (macOS-only ML sidecar)
- `src-tauri/build.rs` - `build_cli_sidecar`
- `src-tauri/build.rs` - `build_ml_sidecar` (copy only on change)
- `src-tauri/build.rs` - `STAGE_REVISION`
- `src-tauri/build.rs` - `stage_llama_server` (license copy)
- `src-tauri/build.rs` - `stage_llama_server` (dev dylib copy)
- `src-tauri/build.rs` - `stage_llama_macos` (`install_name_tool` and `codesign`)
