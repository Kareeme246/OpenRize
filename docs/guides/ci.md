# CI

- `.github/workflows/verify.yml` runs `pnpm verify` on `macos-26` for every pull request. `windows-latest` joins on a manual dispatch or when the pull request carries the `run-ci` label, so add the label to any change that touches Windows code. On macOS, clippy compiles the Swift sidecar, which needs Xcode 26+; confirm the GitHub-hosted image still has it before changing the runner label.
- `.github/workflows/release.yml` publishes a GitHub Release and the `latest.json` the in-app updater (`src-tauri/src/updater.rs`) reads, so publishing ships to every user. Procedure: `RELEASING.md`.
