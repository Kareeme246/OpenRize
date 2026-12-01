# The OS is the source of truth for launch at login

Status: Accepted

Date: 2026-11-30

## Context

Launch at login is registered with the operating system, and the user can switch it off there without the app knowing: in System Settings on macOS, or with Task Manager's startup switch on Windows. A copy of the choice kept in `settings.json` would drift from what actually happens at login.

## Decision

- `src-tauri/src/login_item.rs` keeps no stored copy: every read of `state()` asks the OS. It is not in `settings.json`.
- macOS (`login_item/macos.rs`) uses `SMAppService.mainAppService` and maps its status to `Enabled`, `RequiresApproval` or `Disabled`; without that class it reports `Unsupported`.
- Windows (`login_item/windows.rs`) uses a per-user `Run` value named `OpenRize`. Task Manager's switch records an override in `StartupApproved\Run`; an odd first byte there means switched off, and `state()` then reports `Disabled`. Enabling removes that override.
- `set` only calls the OS when the requested state differs from what the OS reports, then returns the state read back from the OS.
- The Settings row (`LaunchAtLoginRow` in `src/pages/Settings.tsx`) re-reads the state on every window focus.
- `from_status` maps `SMAppServiceStatus` 1 (enabled) to `Enabled` and 2 (requires approval) to `RequiresApproval`. Everything else, including 0 (not registered) and 3 (not found, never registered), reads as `Disabled`.

## Consequences

- Do not add a launch-at-login field to settings or cache the state; it would go stale the moment the user changes it outside the app.
- Reading the Windows state means reading both registry keys; reading only `Run` would show the item as on after the user turned it off in Task Manager.

## Source

- `src-tauri/src/login_item.rs` - module docs
- `src/pages/Settings.tsx` - `LaunchAtLoginRow`
- `src-tauri/src/login_item/macos.rs` - `from_status`
