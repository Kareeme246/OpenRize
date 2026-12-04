# CI

- `.github/workflows/verify.yml` runs `pnpm verify` on `macos-26` and `windows-latest`. On macOS, clippy compiles the Swift sidecar, which needs Xcode 26+; confirm the GitHub-hosted image still has it before changing the runner label.
- `.github/workflows/release.yml` publishes a GitHub Release and the `latest.json` the in-app updater (`src-tauri/src/updater.rs`) reads, so publishing ships to every user. Procedure: `RELEASING.md`.
