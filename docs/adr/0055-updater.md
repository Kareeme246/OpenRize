# Updates check on a schedule with bounded timeouts and flush state before restarting

Status: Accepted

Date: 2026-11-30

## Context

The in-app updater (`src-tauri/src/updater.rs`, on `tauri_plugin_updater`) has to notice new releases without the user asking, never wedge itself on a bad network, and restart into the new version without losing the open activity segment or break. The update status has one phase at a time: while it reads `Checking`, every later check is refused, so a connection held open without data would block checks for the rest of the run. The plugin's whole-request timeout covers the check but is not carried over to the download, and a total limit on the download would fail large updates on slow links. On Windows the plugin exits the process directly to run the installer, bypassing `RunEvent::Exit`.

## Decision

- `spawn_scheduler` checks `FIRST_CHECK_DELAY` (10 s) after launch, then every `CHECK_INTERVAL` (1 h). `on_focus` checks again when at least `FOCUS_CHECK_MIN_GAP` (5 min) has passed since the last attempt.
- Debug builds never check (`no_updates_reason`). In a debug build, setting `OPENRIZE_SIMULATE_UPDATE` fakes an available update (`simulate`).
- `find_update` bounds the check with `CHECK_TIMEOUT` (30 s for the whole request) and the client with `CONNECT_TIMEOUT` (15 s) and `STALL_TIMEOUT` (60 s for the response to start, or between two reads). The download has only the stall limit, no total limit.
- After a successful install, `install` restarts with `AppHandle::request_restart`, so `RunEvent::Exit` runs `flush_on_exit` and closes the activity segment.
- On Windows, `find_update` registers `on_before_exit` to run `flush_on_exit` and `cleanup_before_exit`, flushing the same activity and break state before handing off to the installer.

## Consequences

- Removing a timeout can leave the phase stuck on `Checking` and silently stop all later checks.
- Adding a total download limit would break updates on slow links.
- Any new exit path that bypasses `RunEvent::Exit` needs its own `flush_on_exit` call (see ADR 0051).

## Source

- `src-tauri/src/updater.rs` - module docs
- `src-tauri/src/updater.rs` - `CHECK_TIMEOUT`
- `src-tauri/src/updater.rs` - `STALL_TIMEOUT`
- `src-tauri/src/updater.rs` - `find_update` (Windows `on_before_exit`)
