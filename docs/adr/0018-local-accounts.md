# Local accounts are data folders, not a security boundary; switching restarts the app

Status: Accepted

Date: 2026-11-30

## Context

People want to keep separate sets of tracked time (for example per job) on one machine. The stores are opened once per process and owned by it, so swapping data folders inside a running app would mean reopening every store live. Data created before accounts existed sits in the data folder itself, and a person may want to move it into a new account. Moves and switches can be interrupted by a crash, and on Windows a file can stay open for a moment after its process exits (a dying previous process or a scanner). The account list is a user-editable file, and an account id becomes a folder name.

## Decision

- An account is a name and a data folder (`src-tauri/core/src/accounts.rs`). There is no password and no sync; accounts are not a security boundary. The data dir itself is "No account"; other accounts live in `accounts/<id>/` beside `accounts.json` and `switch.json`.
- Switching restarts the app, so the core module deals only in paths and files. The app side (`src-tauri/src/accounts.rs`) writes a `Handoff` to `switch.json`, pauses running work into `SWITCH_PAUSED_KEY` and calls `request_restart`. Nothing resumes by itself, and a switch lasts at least `SWITCH_MIN_MS`.
- Work started during that wait (from the tray or `rize`) is paused too in `restart_when_due`, so nothing keeps counting against data the next account cannot see. A move into a new account pauses nothing, because the work goes with its data.
- `launch` runs first at every launch, before any store opens: it repairs the registry, finishes a requested move and says which folder to open. A move's handoff stays until `adopt` finishes, so a crash resumes it.
- `adopt` moves No account's database and `ml/` into the registered account `id`. It holds both folders' store locks, checkpoints the WAL first and refuses if it cannot, so a database is never split from its WAL. It uses renames only, so it is safe to re-run after a crash; `switch.json` is cleared only at the last step.
- `rename_when_free` retries `fs::rename` for about two seconds (`RENAME_ATTEMPTS` x `RENAME_PAUSE`) only when Windows reports the file in use; other platforms never retry. A failure leaves everything in place.
- `read_file` drops registry entries whose id fails `is_valid_id` (32 lowercase hex characters).
- A registry written by a newer release (`Registry::newer`) is shown as it is and never rewritten: `Registry::save` refuses, and the app's `editable` check blocks changes.
- The test of `rename_retrying` (`a_file_another_program_holds_is_waited_for_and_then_reported`) holds the file open with `share_mode(1)`, which is `FILE_SHARE_READ` alone. Without `FILE_SHARE_DELETE` in the share mode, Windows refuses to rename the file with `ERROR_SHARING_VIOLATION` (32): the in-use case the retry exists for.

## Consequences

- Nothing about accounts may be presented or relied on as access control.
- Any new per-account state has to live in the account's data folder and survive a restart; no code should try to swap stores in a running process.
- Removing the id check would let an edited `accounts.json` point a folder path anywhere.

## Source

- `src-tauri/core/src/accounts.rs` - module docs
- `src-tauri/core/src/accounts.rs` - `Registry::newer`
- `src-tauri/core/src/accounts.rs` - `read_file` (id filter)
- `src-tauri/core/src/accounts.rs` - `launch`
- `src-tauri/core/src/accounts.rs` - `adopt`
- `src-tauri/core/src/accounts.rs` - `rename_when_free`
- `src-tauri/src/accounts.rs` - module docs
- `src-tauri/src/accounts.rs` - `restart_when_due`
- `src-tauri/core/src/accounts.rs` - `a_file_another_program_holds_is_waited_for_and_then_reported` (`share_mode(1)`)
