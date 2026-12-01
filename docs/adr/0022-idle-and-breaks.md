# Presence is input or a display-awake assertion; being away ends the segment at once

Status: Accepted

Date: 2026-11-30

## Context

Activity is sampled every second, and "idle" is normally time since the last keyboard or mouse input. That is wrong in several cases:

- Watching a video or sitting in a call gives no input, yet the person is there.
- When the idle threshold is crossed, the person actually left at their last input, not at the threshold.
- macOS wakes a sleeping Mac for background work (Power Nap, iCloud) with the display off, and the idle clock alone then reads as fresh input. A locked screen or a switched-out session also means nobody is there.
- Sleep or a closed lid stops the 1 Hz tick altogether, so the next tick would otherwise stretch the open segment over the sleep.
- Windows cannot attribute display-required requests to a process without admin rights.

## Decision

- `WindowSample::keeps_display_awake` (`src-tauri/core/src/capture.rs`) is the only sign of presence without input. macOS reads it from the app's display-awake power assertion; Windows infers it from fullscreen, or a display request together with active audio or recording.
- In `ActivityStore::tick`, display-awake counts as the user being there: during an activity segment, idle is measured from the later of the last input and the last time the assertion was seen (`watched_at_ms`), which rides out brief assertion drops. It never ends a break; only input does.
- When the idle threshold is crossed, the activity segment is closed at the last input (`idle_since`), not at the moment the threshold was crossed; the time in between was idle.
- Explicit breaks are a user action, not automatic capture: a break segment (other than `IDLE_LABEL`) stays open even while capture is paused.
- `user_is_away` on macOS (`src-tauri/src/capture/macos.rs`) is true when the screen is locked, the session is switched out, or every display is asleep. Then `ActivityStore::tick_away` ends the segment now, not at the last input, and treats the time as idle.
- Suspend and resume come from `NSWorkspaceWillSleepNotification` and `NSWorkspaceDidWakeNotification` (system sleep), not `NSWorkspaceScreensDidSleep/Wake`, so display sleep and dark wakes are not mistaken for them; those are handled through `user_is_away`.
- The sampler (`spawn_sampler` in `src-tauri/src/activity.rs`) closes the active segment at `last_sample_time + 1000` when more than 10 s passed between ticks, so sleep time is not counted.

## Consequences

- A new platform needs its own `keeps_display_awake` and `user_is_away`, or video watching reads as idle and background wakes read as work.
- Changing which notifications drive suspend and resume risks treating display sleep as a system sleep.

## Source

- `src-tauri/core/src/activity.rs` - `ActivityStore::tick` (`idle_ms` from `watched_at_ms`)
- `src-tauri/core/src/activity.rs` - `ActivityStore::tick` (explicit break while paused)
- `src-tauri/core/src/activity.rs` - `ActivityStore::tick` (`idle_since`)
- `src-tauri/core/src/activity.rs` - `ActivityStore::tick_away`
- `src-tauri/core/src/capture.rs` - `WindowSample::keeps_display_awake`
- `src-tauri/src/activity.rs` - `spawn_sampler` (sleep gap check)
- `src-tauri/src/capture/macos.rs` - `user_is_away`
- `src-tauri/src/capture/macos.rs` - `register_sleep_listeners`
