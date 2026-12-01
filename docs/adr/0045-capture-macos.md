# macOS capture reads titles through Accessibility and asks browsers by bundle id

Status: Accepted

Date: 2026-11-30

## Context

The sampler needs, every second, the frontmost app, its window title, and for browsers the page URL and window mode. Reading titles from the window list would need Screen Recording permission. Browser URLs are only available by scripting the browser, and Apple Events default to a two-minute timeout, so a hung browser or an unanswered Automation prompt could stall the sampler. Scripting runs with the app's Automation grants, so what runs and what it addresses must not be steerable from outside. On a laptop, App Nap can throttle the sampler. The focused window is almost always the right source for a title, but not for a popup, picture-in-picture or a detached DevTools panel, where it can be missing or untitled.

## Decision

- `capture/macos.rs` gets the frontmost app from `NSWorkspace`, the window title through the Accessibility API (no Screen Recording permission), and the browser URL and window mode through AppleScript.
- Titles are resolved from `TitleSource::IN_ORDER` (`capture/title.rs`): `FocusedWindow`, then `MainWindow`, `FocusedElementWindow`, `WindowList`; the first usable title wins.
- `ask_browser` asks only an exact list of bundle ids (Safari, Chrome, Brave, Edge, Arc) and the script addresses the browser by that id (`tell application id`), so an app merely named like a browser is never scripted and none is launched by name. Every other app gets `None`; a browser that does not answer in time gives the default (unknown) reply.
- Each script has its own `with timeout of 1 second`, and `run_script` kills `osascript` after `SCRIPT_DEADLINE` (1.5 s) in case it does not end first.
- `run_script` starts `/usr/bin/osascript` by absolute path with `env_clear()`, so neither `PATH` nor an `OSA*`/`DYLD_*` variable chooses what runs with the app's Automation grants.
- `AppNapAssertion::begin` uses `NSActivityOptions::UserInitiatedAllowingIdleSystemSleep`: it keeps the sampler off App Nap without a `PreventUserIdleSystemSleep` assertion, so the Mac still idle-sleeps.
- `keeps_display_awake` counts both `PreventUserIdleDisplaySleep` and `NoDisplaySleepAssertion` (`DISPLAY_TYPES`): IOPMLib.h deprecates the second as an alias of the first, but Firefox-based browsers such as Zen still take it while playing video.

## Consequences

- Supporting a new browser means adding its exact bundle id to `ask_browser`; matching by app name is not allowed.
- Raising `SCRIPT_DEADLINE` or dropping the script's own timeout lets one slow browser delay every tick.
- Switching to a stronger power assertion would keep Macs awake.
- Reading titles some other way that needs Screen Recording would add a permission prompt the app does not otherwise need.

## Source

- `src-tauri/src/capture/macos.rs` - module docs
- `src-tauri/src/capture/macos.rs` - `SCRIPT_DEADLINE`
- `src-tauri/src/capture/macos.rs` - `ask_browser`
- `src-tauri/src/capture/macos.rs` - `run_script`
- `src-tauri/src/capture/macos.rs` - `AppNapAssertion::begin`
- `src-tauri/src/capture/title.rs` - `TitleSource`
- `src-tauri/src/capture/macos.rs` - `keeps_display_awake` (`DISPLAY_TYPES`)
