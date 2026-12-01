# Windows data moves from Roaming to Local AppData by a verified, resumable copy

Status: Accepted

Date: 2026-11-30

## Context

Older Windows builds kept data in Roaming AppData; current ones use Local AppData, matching Tauri 2's `PathResolver` (`dirs::data_local_dir()` plus the identifier). An updated app has to bring the old data across on its first run. The move can be interrupted at any point, can cross volumes, and races with `rize`, which may be reading the old folder. The folder holds one database per account, each a `.db`/`-wal`/`-shm` set that must stay consistent. Some entries in the data directory are not user data: `config` (Windows settings) and `models` (local GGUF files shared by every account).

## Decision

- `src-tauri/core/src/data_location.rs` owns the rule. "Has data" (`has_data`) means an `activity.db` or an `accounts.json`. The app calls `adopt` at startup, before any store is open; `rize` calls `choose` (via `paths::app_data_dir`), the same rule, read-only.
- `adopt` moves data from `legacy` into `local` only when only `legacy` has data. Nothing is merged: if both have data, `local` wins and `legacy` is left untouched. It takes the old folder's lock itself with `lock_stores(legacy, true)`, waiting out `rize`, and holds it for the whole move.
- A `MARKER_FILE` (`.moving-from`) in `local` holds the old path while a move is under way; its presence means the move was interrupted. It is not data and is not under `STAGING_PREFIX`, whose folders are swept as leftover copies.
- Entries are moved in `rank` order with the database files last, so an interruption leaves the old folder looking like the one with data. `unfinished_dir` lets the database decide where the data is, since the account list may already have moved.
- Nothing already in `local` is replaced: `move_entries` refuses before moving anything, except when resuming, where an entry on both sides that verifies identical was already published and the old one is removed.
- Entries are renamed; across devices, `copy_entries` copies everything into a staging folder in `local`, verifies size and hash, renames it into place, then removes the old entries. It is a raw copy, not SQLite's backup API, because the folder holds one database per account. A failure to remove old entries after publishing costs only tidiness, since `local` wins from then on.
- On failure, everything is put back and `legacy` serves this launch; the app finishes the move at its next start.
- `move_unfinished` reports an interrupted move. `rize` then refuses to edit (`Client::request` tells the user to start the app), because only the starting app may touch a database that may be apart from its journal. `Client::follow_app` re-resolves the data folder while waiting for the app, so a `rize` that started the app follows the move.
- `CONFIG_DIR` and `MODELS_DIR` are never counted, moved or removed by `data_location`, and no export includes the models.

## Consequences

- `adopt` must run before any store is opened, and `rize` must never perform or resume the move itself.
- Reordering `rank` or removing the marker breaks recovery from an interrupted move.
- New non-data entries in the data directory must be excluded in `move_entries` like `config` and `models`.

## Source

- `src-tauri/cli/src/client.rs` - `Client::follow_app`
- `src-tauri/cli/src/client.rs` - `Client::request` (unfinished move check)
- `src-tauri/core/src/data_location.rs` - module docs
- `src-tauri/core/src/data_location.rs` - `MARKER_FILE`
- `src-tauri/core/src/data_location.rs` - `move_unfinished`
- `src-tauri/core/src/data_location.rs` - `unfinished_dir`
- `src-tauri/core/src/data_location.rs` - `adopt`
- `src-tauri/core/src/data_location.rs` - `rank`
- `src-tauri/core/src/data_location.rs` - `move_entries` (existing entries)
- `src-tauri/core/src/data_location.rs` - `copy_entries`
- `src-tauri/core/src/data_location.rs` - `copy_and_publish` (removing old entries)
- `src-tauri/core/src/paths.rs` - module docs
- `src-tauri/core/src/paths.rs` - `CONFIG_DIR`
- `src-tauri/core/src/paths.rs` - `MODELS_DIR`
