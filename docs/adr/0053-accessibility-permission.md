# Accessibility is judged by a probe and requested only on a button press

Status: Accepted

Date: 2026-11-30

## Context

On macOS the app reads window titles through the Accessibility API. Whether that works is not the same as whether the trust flag (`AXIsProcessTrusted`) says it does: the flag can read true while calls still fail, and macOS only gives a process Accessibility on its next launch after the user grants it. The system prompt is intrusive, so showing it on launch, or on every poll, would nag. Accessibility is not required: the app tracks apps without it, but window titles sharpen categories and projects.

## Decision

- The state shown for Accessibility (`PermissionInfo::state`) comes from a probe of the running process, not from the trust flag alone.
- `permissions/macos.rs` `probe` asks the Accessibility service for `AXFocusedApplication` through the system-wide element, which needs no app to cooperate. A process that is not really trusted gets `kAXErrorAPIDisabled` whatever the flag says.
- Every `POLL` (2 s) pairs the flag with the probe, and `Tracker` (`permissions/accessibility.rs`) folds readings into one `AccessibilityState`, needing `SETTLE_READINGS` failing probes before it gives up on a working state. Only a grant seen this run (the flag was false earlier in this process), followed by failing probes, becomes `RelaunchRequired`; otherwise it is `NotWorking`.
- `request_accessibility` shows macOS's own prompt and is only ever called from a button the user pressed (in `Onboarding.tsx` and Settings).
- One reading of Accessibility (`useAccessibilityState` in `src/App.tsx`) feeds both the first-run screen and the relaunch screen, so they cannot disagree about who owns a restart. `RelaunchModal` is not open while the first-run screen itself asks for the relaunch (`relaunchModalOpen`).
- `RelaunchModal` has no close or "later": Accessibility only arrives on the next launch, and Escape is ignored.
- The UI labels Accessibility "Recommended", not "Required" (`roleLabel` in `src/lib/permissions.ts`).

## Consequences

- Reporting the trust flag alone would show Accessibility as working while titles are still missing.
- Any new place that requests the permission must be behind an explicit user action.
- A second, independent Accessibility reading in the frontend could show the first-run screen and the relaunch dialog at once.

## Source

- `src-tauri/src/permissions.rs` - `PermissionInfo::state`
- `src-tauri/src/permissions.rs` - `request_accessibility`
- `src-tauri/src/permissions/accessibility.rs` - module docs
- `src-tauri/src/permissions/macos.rs` - `probe`
- `src/App.tsx` - `App` (`useAccessibilityState`)
- `src/components/RelaunchModal.tsx` - `RelaunchModal`
- `src/lib/permissions.ts` - `roleLabel`
