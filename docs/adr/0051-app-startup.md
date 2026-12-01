# App startup runs in a fixed order before any store opens

Status: Accepted

Date: 2026-11-30

## Context

Several startup steps change the data folder or the files in it, and each must finish before anything opens the database: a second launch must not open it at all, data from older Windows builds lives in a different folder, files from installs older than the private-data change still have open permissions (and SQLite gives new files beside the database the database's own mode), the account list may need repair or a requested move may be half done, and a `rize` edit made while the app was closed may still be running. Quitting has the opposite problem: an open break and the activity segment must be closed at the real quit time, and the Windows updater exits without a `RunEvent::Exit`.

## Decision

In `run` and its `setup` closure in `src-tauri/src/lib.rs`:

- `tauri_plugin_single_instance` is registered first, so a second launch exits before it opens the database; the running copy comes forward instead (unless the second launch has `--background`).
- `caption::prepare` runs on the main window before it is shown or any saved size is applied to it.
- `data_location::adopt` picks the data root: Local AppData on Windows, moving existing data across from Roaming, where older builds kept it. This runs before any store or lock.
- `private_fs::repair` fixes the data root and `config_dir()` for installs from before the data was made private, before SQLite opens anything.
- `accounts::launch` repairs the account list and finishes a requested move, before any store opens.
- `state::lock_stores(&dir, true)` blocks until any `rize` edit made while the app was closed is done, and the lock is then kept (`rpc::StoresLock`) for as long as the app runs. Only after that does `AppState::load` open the stores.
- `flush_on_exit` shuts down the AI runtime, ends an open break (`breaks::on_exit`) and closes the activity segment at the real quit time. It runs on `RunEvent::Exit` and from the updater's `on_before_exit`, since the Windows updater exits without a `RunEvent::Exit`.

## Consequences

- New startup work that touches the data folder goes before `lock_stores`; anything that opens a store goes after it.
- Moving the single-instance plugin later, or opening a store earlier, lets a second process touch the database.
- Skipping `flush_on_exit` on a quit path leaves the next launch to close the segment at its own start time, over-counting the gap.

## Source

- `src-tauri/src/lib.rs` - `run` (single-instance plugin)
- `src-tauri/src/lib.rs` - `run` (`caption::prepare`)
- `src-tauri/src/lib.rs` - `run` (`data_location::adopt`)
- `src-tauri/src/lib.rs` - `run` (`private_fs::repair`)
- `src-tauri/src/lib.rs` - `run` (`accounts::launch`)
- `src-tauri/src/lib.rs` - `run` (`lock_stores`)
- `src-tauri/src/lib.rs` - `flush_on_exit`
