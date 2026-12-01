# Release workflow compiles without secrets and scopes every token

Status: Accepted

Date: 2026-11-30

## Context

A release build runs a lot of code that the project does not write: the frontend build, every crate's build script and proc macro, and `src-tauri/build.rs`. Any of it could read secrets present in the environment. The Apple signing and notarization credentials and the updater key (`TAURI_SIGNING_PRIVATE_KEY`) must not be exposed to it. Likewise, write tokens should exist only where something is actually written.

Updater artifacts must be signed, and only the release workflow holds the key. Without it, `tauri build` exits 1 after writing the installer.

Installed copies refuse an update whose signature does not name the version (`requireSignedVersion`).

## Decision

- Each platform job compiles first with no secrets: `pnpm tauri build --no-bundle -- --locked`. `--locked` fails the build if `Cargo.lock` is out of date.
- Secrets appear only from the bundling step on (`pnpm tauri bundle`, which compiles nothing). On macOS the Tauri CLI then signs and notarizes the app and ML sidecar, and packs and minisigns the updater's `openrize.app.tar.gz`. The Windows job does the same with `--bundles nsis` and only the updater key. RELEASING.md lists the secrets.
- The workflow default is `permissions: contents: read`. Before publishing, the `tag` job is the only one with `contents: write`, and creating or verifying the tag is its only step.
- The `notes` job is read-only and passes no token to git-cliff: `cliff.toml` uses git history alone.
- The `publish` job checks, before the release is created, that every updater signature's trusted comment names `version:$VERSION`, so a mismatch fails in CI rather than on users' machines.
- `scripts/tauri.sh build` adds `--config '{"bundle":{"createUpdaterArtifacts":false}}'` when bundling without `TAURI_SIGNING_PRIVATE_KEY` or `TAURI_SIGNING_PRIVATE_KEY_PATH`, so source builds still produce an installer. Configs merge in order, so a later caller `--config` wins. `--no-bundle` writes no artifacts and gets no override: the release workflow compiles that way without the key, then signs in `tauri bundle`, and the config is compiled into the binary.
- The `publish-r2` job calls the reusable workflow as `./.github/workflows/publish-r2.yml`. Local reusable calls resolve at the caller commit without a checkout; the `./` form stays for actionlint compatibility until it supports `$/` references.

## Consequences

- Never move a secret into the compile step or merge the two steps back into one `pnpm tauri build`.
- Adding a write permission to any job other than `tag` and `publish` widens the blast radius of a compromised dependency.
- `scripts/tauri.sh` must keep the `--no-bundle` case free of the override, or release binaries would be compiled with updater artifacts disabled.

## Source

- `.github/workflows/release.yml` - `tag` job
- `.github/workflows/release.yml` - `notes` job
- `.github/workflows/release.yml` - `macos` job, `pnpm tauri build --no-bundle` step
- `.github/workflows/release.yml` - `macos` job, step "Write App Store Connect API key"
- `.github/workflows/release.yml` - `windows` job, `pnpm tauri build --no-bundle` step
- `.github/workflows/release.yml` - `publish` job, step "Verify exact selected asset set" (`verify_platform`)
- `.github/workflows/release.yml` - `publish-r2` job `uses`
- `scripts/tauri.sh` - `build` branch
