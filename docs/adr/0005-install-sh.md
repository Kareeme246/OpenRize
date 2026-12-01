# install.sh is the CLI installer contract and runs only when fully downloaded

Status: Accepted

Date: 2026-11-30

## Context

`install.sh` installs the `rize` CLI on its own by extracting it from the updater's `openrize.app.tar.gz` release asset; there is no separate CLI asset. Users typically pipe it from the network into bash, so:

- A download cut off midway must not run a partial script.
- The installer must only install a binary that is notarized and signed by the OpenRize Developer ID.
- A release that fails that check should be caught when it is built, not when users install it.
- It must run on stock macOS, where GNU-only tools such as `sort -V` are not available.

## Decision

- The code signing requirement lives in one top-level, unindented line, `requirement='...'`, at the top of `install.sh`. `install.sh` verifies the extracted binary with `codesign --verify --strict --check-notarization -R="$requirement"` and installs nothing if it fails.
- The release workflow's step "Verify the bundled CLI passes the installer's check" reads that exact line out of `install.sh` with `sed` and checks the bundled `Contents/MacOS/rize` against it before anything is uploaded.
- All of the script's work is in `main`, which is called only on the last line (`main "$@"`), so a truncated download defines a function and executes nothing.
- Version comparison (whether the installed `rize` is older than the release) compares numeric components in `awk`, without `sort -V`.

## Consequences

- The `requirement=` line must stay at top level, unindented and single-quoted, or the release workflow's `sed` extraction finds nothing and the release fails.
- Changing the requirement changes what both the release check and every user install accept; they move together because they read the same line.
- New top-level commands added outside `main` would run even from a partial download; keep work inside `main`.

## Source

- `.github/workflows/release.yml` - `macos` job, step "Verify the bundled CLI passes the installer's check"
- `install.sh` - `requirement`
- `install.sh` - `main`
- `install.sh` - `main` (`older` version comparison)
