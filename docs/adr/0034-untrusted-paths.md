# Paths from settings, database rows and other apps' windows are untrusted

Status: Accepted

Date: 2026-11-30

## Context

Several paths and strings the app acts on are not chosen by the app:

- A `local_model` setting names a model file; a settings file can be edited by hand.
- A `model_artifacts` row names a personal model directory that the app may load or delete.
- On Windows, a window's AppUserModelID and its relaunch display name are set by whoever owns the window. `SHLoadIndirectString` opens whatever file an `@...` string names, wherever it is, and `shell:AppsFolder\<id>` lookups can be steered by an id with separators or colons.
- The webview can call Tauri commands; any command that takes a path lets the page point it anywhere.

## Decision

Treat these values as untrusted and check them before the filesystem or the shell acts on them.

- `paths::model_file` accepts only a plain file name (a single normal path component) and joins it to the models folder; anything else is `None`, so a setting never reaches outside that folder.
- `paths::model_artifact` canonicalizes the stored path and accepts it only if it is a `.mlmodelc` directly inside `ml_dir`; otherwise it logs and returns `None`, so a row never chooses what gets deleted or loaded.
- `src-tauri/src/capture/windows/claims.rs` holds the checks for window claims, with no Windows calls so its tests run on every platform:
  - `is_safe_indirect` passes only an installed package's own resource (`@{PackageFullName?ms-resource:...}`, never a `.pri` path) or `@<file>,-<id>` for a file under one of the given roots or the `%SystemRoot%`/`%windir%`/`%ProgramFiles%` variables (folders only an administrator can write). Network and device paths and `..` never pass.
  - `is_shell_app_id` passes a plain id (`Company.Product`, `Family_publisherid!App`) or `{known folder GUID}\relative\path.exe`; anything else with a separator or a colon is refused.
- `relaunch_name` in `capture/windows/identity.rs` builds the roots from `SystemRoot` and the Program Files variables and calls `is_safe_indirect` before `SHLoadIndirectString`.
- `open_data_dir` in `src-tauri/src/commands.rs` takes no path: it opens the open account's folder, so the webview cannot redirect it.

## Consequences

- New code that loads, deletes or opens a path taken from settings, the database or another app must go through a check like these, not a bare `join`.
- Loosening `is_safe_indirect` or `is_shell_app_id` lets any app on the machine make OpenRize open an arbitrary file or shell item.
- Commands exposed to the webview should derive paths in Rust rather than accept them.

## Source

- `src-tauri/core/src/paths.rs` - `model_file`
- `src-tauri/core/src/paths.rs` - `model_artifact`
- `src-tauri/src/capture/windows/claims.rs` - module docs
- `src-tauri/src/capture/windows/claims.rs` - `is_safe_indirect`
- `src-tauri/src/capture/windows/claims.rs` - `is_shell_app_id`
- `src-tauri/src/capture/windows/identity.rs` - `relaunch_name`
- `src-tauri/src/commands.rs` - `open_data_dir`
