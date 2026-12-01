# One process owns the stores and reads use a separate connection

Status: Accepted

Date: 2026-11-30

## Context

The data folder is used by two kinds of process: the running app, and the `rize` CLI, which opens the stores itself when the app is closed. Two writers on the same stores would corrupt each other's view, and only the app should create or migrate the database; a `rize` built for another schema version must not touch it.

Inside the app, the 1 Hz sampler writes through the activity store's mutex every tick. A long read, such as a year-long aggregation, or background classification work, must never hold that mutex and stall the tick.

## Decision

- One process owns the stores, enforced by an exclusive lock on `paths::LOCK_FILE` (`app.lock`) taken with `state::lock_stores`. The app holds it for its whole life; `rize` holds it for one request while the app is closed.
- `AppState::load` is the app's path: it creates and migrates the database as needed. Loading closes any segment left open, so the caller must already hold the lock.
- `AppState::open_existing` is `rize`'s path: it creates and migrates nothing. A missing database is reported as no data, and a `user_version` other than `SCHEMA_VERSION` is reported as incompatible (update the app, or update `rize`). The caller must hold the lock.
- `AppState::activity_reader` is a second connection to the same database (`ActivityStore::open_reader`), read-only by convention and off the writer's mutex. Read-only commands go through `with_reader` in `src-tauri/src/commands.rs`.
- The background worker in `src-tauri/src/ai/worker.rs` (builds entries, drains `classify_jobs`, owns the sidecar, retrains models) reads through its own connection and never holds the writer lock while the sidecar is working.

## Consequences

- Any new code path that opens the stores must take `lock_stores` first.
- New read-only commands should use `with_reader`, not `state.activity`; putting a heavy query on the writer stalls sampling.
- `rize` and the app must agree on `SCHEMA_VERSION`; a mismatch is a clear error rather than a migration run by the CLI.

## Source

- `src-tauri/core/src/paths.rs` - `LOCK_FILE`
- `src-tauri/core/src/state.rs` - module docs
- `src-tauri/core/src/state.rs` - `AppState::activity_reader`
- `src-tauri/core/src/state.rs` - `AppState::load`
- `src-tauri/core/src/state.rs` - `AppState::open_existing`
- `src-tauri/src/ai/worker.rs` - module docs
- `src-tauri/src/commands.rs` - `with_reader`
