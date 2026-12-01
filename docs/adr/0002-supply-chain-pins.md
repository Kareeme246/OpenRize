# Pin everything CI and release builds consume

Status: Accepted

Date: 2026-11-30

## Context

Signed release artifacts ship to every user, so the inputs that build them must not move underneath the project:

- GitHub runner labels such as `ubuntu-latest` or `windows-latest` silently migrate to new images.
- Upstream release assets (for example the git-cliff archive) are mutable and can be replaced after the fact.
- Caches are lower-trust inputs than locked sources.
- The Rust compiler itself is an input; local work, CI and releases should all use the same one.
- `pnpm/action-setup` v6.0.9 breaks pnpm 12 on Windows; v6.1.0 adds pnpm 12 support.

## Decision

- Jobs in `.github/workflows/release.yml` and `.github/workflows/publish-r2.yml` run on pinned images (`ubuntu-24.04`, and `windows-2025` for the Windows job, which is what `windows-latest` resolves to today), not floating labels.
- Third-party actions are referenced by commit SHA, with the version in a comment. `pnpm/action-setup` is pinned at v6.1.0 in both `release.yml` and `verify.yml`.
- Downloaded tools are checked against a SHA-256 committed in the workflow: git-cliff is fetched as `GIT_CLIFF_VERSION` and must match `GIT_CLIFF_SHA256` before it is unpacked.
- `rust-toolchain.toml` at the repo root pins one Rust (`channel`) for local work, CI and signed releases. rustup reads it from the repo root and from `src-tauri` alike and installs it on first use. Every workflow runs `rustup toolchain install --no-self-update` to install that toolchain.
- Release builds use locked sources only, never caches: `pnpm install --frozen-lockfile`, `setup-node` with `package-manager-cache: false`, no Rust cache, and `--locked` for Cargo.
- In `verify.yml`, the toolchain is installed before `Swatinem/rust-cache`, so the cache keys on the pinned rustc.

## Consequences

- Upgrading git-cliff means changing `GIT_CLIFF_VERSION` and `GIT_CLIFF_SHA256` together.
- The Rust version is bumped on purpose, in its own change, by editing `rust-toolchain.toml`; no workflow names a Rust version of its own.
- Moving a release job back to a floating runner label, re-enabling a package cache in the release jobs, or dropping the toolchain install step reintroduces silent drift in what signed builds are made from.
- Runner image updates have to be adopted deliberately by editing the label.

## Source

- `.github/workflows/publish-r2.yml` - `publish-r2` job `runs-on`
- `.github/workflows/release.yml` - `prepare` job `runs-on`
- `.github/workflows/release.yml` - `notes` job, step "Download and verify git-cliff"
- `.github/workflows/release.yml` - `macos` job, `pnpm/action-setup` step
- `.github/workflows/release.yml` - `macos` job, `rustup toolchain install` step
- `.github/workflows/release.yml` - `windows` job `runs-on`
- `.github/workflows/release.yml` - `publish` job `runs-on`
- `.github/workflows/verify.yml` - `verify` job, `pnpm/action-setup` step
- `.github/workflows/verify.yml` - `verify` job, `rustup toolchain install` step
- `rust-toolchain.toml` - `[toolchain]`
