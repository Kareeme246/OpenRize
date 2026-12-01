# Data and settings are owner-only on disk

Status: Accepted

Date: 2026-11-30

## Context

The data folder and the settings hold window titles, addresses and client details. Left to the umask, new folders and files are commonly readable by other local accounts, and installs made before this decision already have such files. SQLite creates the `-wal` and `-shm` files with the mode of the database file. A create mode only applies when a file is new. On Windows the profile's ACL already keeps other accounts out.

## Decision

All data and settings I/O goes through `src-tauri/core/src/private_fs.rs`:

- `create_dir_all` creates folders as 0700; `open` and `write` create files as 0600 and also set 0600 on a file that already exists.
- `prepare_database` makes the database file private before SQLite opens it (and tightens an existing `-wal`/`-shm`), so the files SQLite creates beside it inherit that mode. An empty file is a new database to SQLite, so creating it here is safe.
- `repair` walks a path and removes group and other access, for installs whose files were made with the default umask. It only removes bits, so it is safe at every launch and costs one `lstat` per file once done. It does not follow symlinks, and failures are skipped.
- On Windows none of these change permissions.

## Consequences

- Writing a data or settings file with plain `std::fs` would reintroduce umask-dependent permissions; use `private_fs`.
- `prepare_database` must run before SQLite opens the database, and `repair` before anything opens the stores (see the startup order).
- `repair` never adds permissions and never touches a symlink's target.

## Source

- `src-tauri/core/src/private_fs.rs` - module docs
- `src-tauri/core/src/private_fs.rs` - `open`
- `src-tauri/core/src/private_fs.rs` - `prepare_database`
- `src-tauri/core/src/private_fs.rs` - `repair`
