# Rust owns state; the frontend replaces it from full answers

Status: Accepted

Date: 2026-11-30

## Context

Timers, timer sections, break state and settings live in the Rust backend and on disk. They also change without the frontend asking: the tray can pause a timer, the break engine moves through its phases on its own, and `rize` or another window can change settings. A frontend that patched its own copy after each command could drift from what is on disk, or show a timer that does not exist. Countdowns, on the other hand, change every second, and sending an event every second for them would be wasteful.

## Decision

- Rust owns the state; the frontend mirrors it. `src/lib/breaks.ts` mirrors the break types in `src-tauri/src/breaks`, whose engine is the state machine.
- Every timer command answers with the full list, and `useTimers` replaces its state from it, never patching (`send` resolves to that list, or `null` when the command failed). The UI cannot invent a timer that is not on disk.
- Rust broadcasts the authoritative timer list on `TIMERS_CHANGED` (for example after a pause from the tray), and `useTimers` replaces its state from it.
- `useTimerSections` treats the Stopwatches page's sections the same way: state is replaced from each command's full list and from `TIMER_SECTIONS_CHANGED`.
- `useBreaks` takes Rust's break state from `break-state-changed`. Countdowns derive from its timestamps against a local `now`, so the backend emits only on structural changes.
- `useSettings` `update` paints the new settings first so the control feels instant, then replaces them with the settings Rust saved (after its normalization).

## Consequences

- New backend-owned collections should follow the same pattern: commands return the whole collection and an event broadcasts it on outside changes.
- Patching local state from a command's input instead of its answer can show values Rust rejected or adjusted.
- Per-second break events are unnecessary; anything that changes every second is computed in the frontend from timestamps.

## Source

- `src/hooks/useBreaks.ts` - `useBreaks`
- `src/hooks/useSettings.tsx` - `update`
- `src/hooks/useTimerSections.ts` - `useTimerSections`
- `src/hooks/useTimers.ts` - `useTimers` (`TIMERS_CHANGED` listener)
- `src/hooks/useTimers.ts` - `send`
- `src/lib/breaks.ts` - module docs
