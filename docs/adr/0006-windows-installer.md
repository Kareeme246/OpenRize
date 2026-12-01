# Windows installer hooks are best effort and time-bounded; the installer stays unsigned

Status: Accepted

Date: 2026-11-30

## Context

On Windows the app ships as an NSIS installer built by Tauri. Installer hooks put `rize` on the user PATH and clean up on uninstall. Forces:

- A failed hook must never block an install, an in-app update or an uninstall.
- `nsExec` otherwise waits for its child forever, with no window and no way out, so one wedged `rize` process would hang the installer, an update or an uninstall.
- An in-app update runs the old uninstaller with `/UPDATE`; the PATH entry and the login item must survive it.
- NSIS reads the hooks file as ANSI unless it has a byte order mark.
- Tauri names the installer after the product (`OpenRize_<version>_x64-setup.exe`), while the macOS assets, `latest.json` and the R2 publisher use lowercase names.
- Git Bash mangles POSIX-looking arguments such as `/S`.

## Decision

- `src-tauri/windows/hooks.nsh` is wired in by `bundle.windows.nsis.installerHooks` in `tauri.windows.conf.json`. It is ASCII only, and every result is discarded (`Pop $0`).
- Every command runs as `nsExec::Exec /TIMEOUT=${OPENRIZE_EXEC_TIMEOUT}` (30000 ms). The timeout gives up after 30 seconds with no output from the child, terminates it and pushes "timeout" instead of an exit code, so the worst case is a missing PATH entry. `rize install-path` and `uninstall-path` finish in well under a second, so the bound only fires when something is wrong.
- `NSIS_HOOK_POSTINSTALL` runs `rize install-path`, so the PATH entry exists before the app is ever opened. It is not the only place: the app re-checks at every launch (`install_bundled_cli` in `src/cli_install/windows.rs`). Both add the folder only if it is missing, so updates and reinstalls change nothing.
- `NSIS_HOOK_PREUNINSTALL` does its work only when `$UpdateMode <> 1`: it runs `rize uninstall-path` and deletes the HKCU Run and StartupApproved values named `OPENRIZE_RUN_VALUE`.
- `OPENRIZE_RUN_VALUE` in `hooks.nsh` and `VALUE` in `src-tauri/src/login_item/windows.rs` are the same string ("OpenRize").
- The NSIS installer stays unsigned; the separate minisign updater key authenticates updates (`pnpm tauri bundle --bundles nsis` with only `TAURI_SIGNING_PRIVATE_KEY`).
- The release workflow stages the installer and its `.sig` under lowercase names (`openrize_<version>_x64-setup.exe`). The signature covers the bytes, not the name.
- `scripts/windows-installer-smoke.sh` installs the installer as a user would and checks that the app and `rize` land in the install folder, `rize` is on the user PATH exactly once (also after a `/S /UPDATE` run), and uninstall removes the PATH entry and login item. Every program runs through `run_bounded`, which names the still-running processes when a bound is hit. Arguments go in a generated PowerShell file. The uninstaller is called with `_?=<install dir>`, which keeps it in place so the call waits for it.

## Consequences

- Renaming the Run value means changing `VALUE` and `OPENRIZE_RUN_VALUE` together, or uninstall leaves a stale login item.
- Any new hook command must use the same `/TIMEOUT` and discard its result.
- Removing the `$UpdateMode` check would drop `rize` from PATH and turn off launch at login on every in-app update.
- Non-ASCII text in `hooks.nsh` would be misread.

## Source

- `.github/workflows/release.yml` - `windows` job, `pnpm tauri bundle --bundles nsis` step
- `.github/workflows/release.yml` - `windows` job, step "Stage Windows installer"
- `scripts/windows-installer-smoke.sh` - module docs
- `scripts/windows-installer-smoke.sh` - silent uninstall `run_bounded` call
- `src-tauri/src/login_item/windows.rs` - `VALUE`
- `src-tauri/windows/hooks.nsh` - module docs
- `src-tauri/windows/hooks.nsh` - `OPENRIZE_RUN_KEY`
- `src-tauri/windows/hooks.nsh` - `NSIS_HOOK_POSTINSTALL`
- `src-tauri/windows/hooks.nsh` - `NSIS_HOOK_PREUNINSTALL`
