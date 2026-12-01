# Stopwatch timers run on the wall clock, start idle and link by tag

Status: Accepted

Date: 2026-11-30

## Context

Stopwatch timers bill time, so their state must be exact and survive restarts and sleep. A monotonic `Instant` stops ticking while a Mac sleeps, so it cannot measure a run that spans a sleep. Linked timers must not drift apart, and a timer someone merely names is not yet time they mean to bill. Timer ids appear in stored data and the CLI, so a reused id could point old references at a new timer.

## Decision

- `TimerStore` in `src-tauri/core/src/timers.rs` is the single source of truth for stopwatch state; timers live in `activity.db`.
- Every instant is a wall-clock epoch ms from `now_epoch_ms`. A timer's time is its segments plus the run in progress (`run_span` / `Timer::run_span_at`).
- The frontend's `elapsedMs` in `src/lib/timers.ts` computes the run in progress as `now - startedAt`, the same as `run_span_at`, so the `now` it passes must be wall-clock time too. Rust owns the timestamps.
- `create_at` inserts a timer idle (`started_at` NULL): the card waits for an explicit Start.
- `Timer::tag` links timers: timers sharing a tag (compared case-insensitively) start and pause together (`linked`, `tagged`).
- `start_all_at` starts every paused timer in the set at the same instant in one transaction, so a linked set reads one clock; a timer already running keeps its own start.
- `take_next_id` hands out `t<n>` ids (`s<n>` for sections) from a counter stored in `settings`, so ids are never reused after a delete. The current rows only seed the counter when none is stored.

## Consequences

- Measuring timer time with `Instant` or `performance.now()` would lose time across sleep and disagree with Rust.
- Creating a timer must never start it.
- Starting linked timers one by one, with separate `now` reads, would make them drift apart.
- Deriving the next id from the current rows would reuse the id of a deleted timer.

## Source

- `src-tauri/core/src/timers.rs` - module docs
- `src-tauri/core/src/timers.rs` - `Timer::tag`
- `src-tauri/core/src/timers.rs` - `TimerStore::create_at`
- `src-tauri/core/src/timers.rs` - `TimerStore::start_all_at`
- `src-tauri/core/src/timers.rs` - `TimerStore::take_next_id`
- `src/lib/timers.ts` - `elapsedMs`
