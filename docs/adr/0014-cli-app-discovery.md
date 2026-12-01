# rize launches only its sibling app or an OpenRize-signed one

Status: Accepted

Date: 2026-11-30

## Context

`rize app start` (and any command that has to wait for the app) launches the OpenRize app. Anything can sit at a known install path or claim the app's bundle identifier, so an app found by looking around the machine cannot be trusted just for being there. The app next to `rize`, however, is as trusted as `rize` itself, and a dev build is found that way, unsigned. Older apps also do not serve `rize` and cannot start in the background; launching one would only open its window.

## Decision

- `app_executable` in `src-tauri/cli/src/client.rs` uses `RIZE_APP` when set; otherwise `choose` takes the sibling `openrize` executable next to `rize` without a signature check.
- Candidates from `installed_apps` (known paths, and `mdfind` by bundle identifier on macOS) are accepted only if `signed_by_openrize` passes. On macOS that is `codesign --verify --strict` against the app identifier and the OpenRize team's Developer ID. An unsigned candidate is refused with an error pointing to `RIZE_APP`.
- `check_version` refuses, on macOS, an app bundle older than `FIRST_RIZE_VERSION` (0.8.10), the first version that serves `rize` and starts in the background.

## Consequences

- `signed_by_openrize` currently returns `true` on platforms other than macOS, so the signature rule is enforced on macOS only.
- Raising the minimum app version that `rize` needs means bumping `FIRST_RIZE_VERSION`.
- Anyone running an unsigned build that is not beside `rize` must point `RIZE_APP` at it explicitly.

## Source

- `src-tauri/cli/src/client.rs` - `choose`
- `src-tauri/cli/src/client.rs` - `FIRST_RIZE_VERSION`
