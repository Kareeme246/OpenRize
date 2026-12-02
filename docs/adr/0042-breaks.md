# Break reminders are a pure state machine and input never ends a break

Status: Accepted

Date: 2026-11-30

## Context

Break reminders depend on time, settings, what the sampler sees, sleep and wake, account switches and running stopwatches. Mixing those decisions with database writes and window calls would make them hard to reason about and test. Several timing edges are easy to get wrong: a sampler tick can race the suspend callback, an idle stretch open at suspend would otherwise run on through the sleep, and the app can die mid-break without its quit callback. A user on a break may also touch the keyboard or mouse without meaning to end it.

## Decision

- `breaks/engine.rs` is the break state machine: a pure function of time, settings and what the sampler sees, with no I/O. `step` and the commands return `Effect`s, and `breaks/mod.rs` drives it and carries them out.
- Lock order is the engine first, then the activity or timer stores.
- The engine lock is never held across a main-thread round trip (tray setters, window calls): the main thread may be waiting on the engine in a break command. Break effects change timers in the store only (`pause_timer_in_store`, `resume_timer_in_store`), and `run` and `pause_for_switch` refresh the tray after dropping the engine lock.
- A taken break is a `break` activity segment (`activity::KIND_BREAK`). The only new record is the decision (taken, skipped, missed, idle-credited) in `breaks/store.rs`.
- The work clock is `streak_ms`; it resets after a qualifying rest.
- Input during a break never ends it (`step_break`). The break ends with End break, at its planned end, or when its segment vanishes (then it is cut short).
- Skipping an interval reminder starts a fresh interval (`streak_ms = 0`); skipping a scheduled break leaves the work clock alone (`skip`).
- While suspended, `step` returns no effects: a sampler tick can race the suspend callback, and only the real resume notification may finish the checkpointed break and resume timers (`power_event`).
- On suspend, an open idle stretch (`idle_seg`) is dropped so it is not credited as a break through the sleep that follows. If the break's segment is already gone at suspend (a stop or session switch just before), the break is finished as cut short at the last tick plus one second, not upgraded to a completed break because its next tick is late.
- `end_for_switch`: switching accounts ends the break now, in its own account. Its stopwatches stay paused, unlike a break that ends by itself, because the account offers to resume them together with the break.
- Normal quit stamps `ended_at` in `on_exit`. `store::close_orphans` treats a still-open taken row as an app that died without that callback: it honours the planned duration but never ends the break after `now`, so a quick relaunch cannot leave a future end.
- Long-running stopwatch reminders (`breaks/stopwatch.rs`) run discovery once a minute. Pending cards follow the break panel's quiet rules and yield to every break state. A run is identified by its timer id and start, never by accumulated time.

## Consequences

- New break behaviour goes into the engine as state and `Effect`s; I/O stays in `mod.rs`. Taking a store lock before the engine lock risks deadlock, and so does touching the tray or a window while holding the engine lock.
- Ending a break on input would end breaks the user is still taking.
- Removing the suspended guard in `step`, or the suspend handling in `power_event`, lets a late tick finish or credit a break wrongly.
- Keying stopwatch reminders on accumulated time would fire again for the same run.

## Source

- `src-tauri/src/breaks/engine.rs` - module docs
- `src-tauri/src/breaks/engine.rs` - `Engine::step`
- `src-tauri/src/breaks/engine.rs` - `Engine::step_break`
- `src-tauri/src/breaks/engine.rs` - `Engine::skip`
- `src-tauri/src/breaks/engine.rs` - `Engine::power_event` (idle stretch at suspend)
- `src-tauri/src/breaks/engine.rs` - `Engine::power_event` (segment gone at suspend)
- `src-tauri/src/breaks/engine.rs` - `Engine::end_for_switch`
- `src-tauri/src/breaks/mod.rs` - module docs
- `src-tauri/src/breaks/mod.rs` - `apply`
- `src-tauri/src/breaks/stopwatch.rs` - module docs
- `src-tauri/src/breaks/store.rs` - `close_orphans`
