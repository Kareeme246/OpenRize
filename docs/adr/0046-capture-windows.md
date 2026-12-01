# Windows capture identifies apps by executable and reads URLs through UI Automation

Status: Accepted

Date: 2026-11-30

## Context

Windows gives no single, stable answer to "which app is in front, what page is it on, and is anyone looking". Executable paths move when apps in versioned folders update. One executable can host many apps: installed web apps run in the browser's executable, `javaw.exe` and `mmc.exe` run whatever file they are given, and packaged apps show through `ApplicationFrameHost`. Browsers expose their URL only through UI Automation, whose calls can block for as long as the browser is hung. The power and session signals are also unreliable: Modern Standby laptops turn the display off on lid close without ever sending `PBT_APMSUSPEND`, `SessionFlags` lock values are documented inconsistently between Windows versions, and `GetTickCount` is coarse (about 15 ms), so the last input can be stamped slightly ahead of the clock.

## Decision

- An app's identity (`capture/windows/identity.rs`) is its lowercased executable name. The full path is not used, since it moves with updates.
- Only an executable in `HOSTS`, or a browser, is qualified as `<executable>/<qualifier>`. Qualifiers, in trust order: the window's AppUserModelID, the package application id, the file a host runs (taken from the command line, never the command line itself).
- An installed Chromium web app is named by `web_app_id`: an AppUserModelID `_crx_<app id>` or a relaunch command with `--app-id=<app id>`; the browser's own windows have neither. Either names the app, so the id does not flip with which signal was readable.
- `command_line` reads another process's command line with `ProcessCommandLineInformation` (Windows 8.1 and later): the kernel copies it out, so no memory of the other process is read and `PROCESS_QUERY_LIMITED_INFORMATION` is enough.
- In `read_active_window`, a window owned by `applicationframehost.exe` is identified by the hosted app's process, never the frame host itself, or every packaged app would merge into one "Application Frame Host". An unresolved frame yields no sample.
- A browser window's URL is read from its address bar through UI Automation on a dedicated `address-bar` worker thread (`capture/windows/address_bar.rs`). `UrlTracker` smooths reads with a grace period, two-read confirmation and retry backoff.
- `classify` judges controls by identifiers browsers do not translate: the Firefox family's AutomationId `urlbar-input` (a ComboBox, not an Edit) and Chromium's `OmniboxView` class (forks prefix it); the find bar and others are plain `Textfield`s.
- `DISPLAY_OFF`, set by the power loop, counts as away in `user_is_away`, since on Modern Standby it is the only sign nobody is looking.
- `session_is_inactive` polls for a switched-out or disconnected session, and reads `SessionFlags` for the locked state only as a fallback while no lock notifications arrive (`SESSION_EVENTS_LIVE`).
- `idle_between` treats a difference longer than uptime, or above `WRAPPED_IDLE_FLOOR` (a near-full wrap of the 32-bit tick count, about 49.7 days), as no idle time, so input stamped just after the clock was read does not fake an Idle break.
- `keeps_display_awake`: a fullscreen foreground app counts on its own. Otherwise the system-wide display request, which any background app can hold, must be backed by an audio session in the foreground app or its descendants.
- `package_app_id` takes the text up to `length - 1`, because the length `GetApplicationUserModelId` returns counts the terminating NUL.
- `locked_after` maps only lock, unlock and logon notifications. Any other code, such as `WTS_CONSOLE_DISCONNECT` (2), gives `None` and is left to the session-state poll (`session_is_inactive`).

## Consequences

- Changing the identity format renames apps in existing data; identities are meant to stay stable across app updates.
- New multi-app hosts go in `HOSTS`; qualifying ordinary executables would split one app into many.
- UI Automation must never run on the sampler thread.
- Removing the wrap floor or the display-request audio check brings back false Idle breaks and false "watching" time.

## Source

- `src-tauri/src/capture/windows.rs` - `DISPLAY_OFF`
- `src-tauri/src/capture/windows.rs` - `session_is_inactive`
- `src-tauri/src/capture/windows.rs` - `WRAPPED_IDLE_FLOOR`
- `src-tauri/src/capture/windows.rs` - `idle_between`
- `src-tauri/src/capture/windows.rs` - `keeps_display_awake`
- `src-tauri/src/capture/windows.rs` - `read_active_window` (frame host)
- `src-tauri/src/capture/windows.rs` - `read_active_window` (`bundle_id`)
- `src-tauri/src/capture/windows/address_bar.rs` - module docs
- `src-tauri/src/capture/windows/address_bar.rs` - `classify`
- `src-tauri/src/capture/windows/identity.rs` - module docs
- `src-tauri/src/capture/windows/identity.rs` - `web_app_id`
- `src-tauri/src/capture/windows/identity.rs` - `command_line`
- `src-tauri/src/capture/windows/identity.rs` - `package_app_id`
- `src-tauri/src/capture/windows.rs` - `lock_notifications_set_and_clear_the_lock`
