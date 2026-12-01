# Settings are one owner-only JSON file, written atomically and normalized in one place

Status: Accepted

Date: 2026-11-30

## Context

Preferences must outlive the data they describe: deleting app data should not reset them. Several processes read and write them (the app and `rize`), sometimes starting at the same moment. A file written by an older build lacks newer fields, and a hand-edited or damaged file may not parse. Earlier Windows builds kept settings in several other places, and dev scripts and tests run isolated instances that must not touch the user's real settings.

## Decision

- Settings are one JSON file, `settings.json`, in `settings::config_dir()`: `$XDG_CONFIG_HOME/openrize`, else `$HOME/.config/openrize` on every platform (not Tauri's `app_config_dir`). On Windows without `XDG_CONFIG_HOME`, `HOME` is ignored (only Git Bash sets it) and the `config` folder under the app's Local AppData folder is used.
- It is config, not data, so it lives outside the data folder.
- `SettingsStore::persist` writes a private temp file through `private_fs::write` and renames it over the real one. A file that does not parse is moved aside as `settings.corrupt-<ms>` and defaults are used; it is never silently reset in place.
- `Settings` and its nested structs are `#[serde(rename_all = "camelCase", default)]`, so a file from an older build loads with new fields defaulted.
- `Settings::normalized` is the only place values are clamped and cleaned; `SettingsStore::load` and `set` both pass through it, so a command can never store something unloadable.
- `SettingsStore::patch` sets one field by its camelCase path (`breaks.enabled`) and leaves every other field as stored, so a change made elsewhere a moment earlier is not written back over. The value must deserialize as that field's type.
- On Windows, the first `config_dir()` call runs `migrate_legacy` from `ConfigEnv::legacy_dirs` (roaming, `%LOCALAPPDATA%\openrize` where only the settings files are taken, and the profile). It takes the most recently written settings, only when the target has none. Each file is copied to a unique staging name and hard-linked into place, which never overwrites, with `settings.json` last because its arrival is what tells another starter to skip. The legacy folder is removed once empty; failures are logged, not fatal.
- An explicit `XDG_CONFIG_HOME` is an isolated instance (dev scripts, tests); no legacy migration runs into it.

## Consequences

- Every new settings field needs a sensible `Default`; any range or format rule goes in `normalized`, not in a command.
- Commands that change one setting should use `patch`, not write a whole `Settings` built from a possibly stale copy.
- The migration is safe to run concurrently only because of the staging copy, the non-overwriting hard link and the ordering; replacing it with a plain copy or rename would break that.

## Source

- `src-tauri/core/src/settings.rs` - module docs
- `src-tauri/core/src/settings.rs` - `Settings`
- `src-tauri/core/src/settings.rs` - `Settings::normalized`
- `src-tauri/core/src/settings.rs` - `config_dir`
- `src-tauri/core/src/settings.rs` - `config_dir` (isolated-instance check)
- `src-tauri/core/src/settings.rs` - `ConfigEnv::legacy_dirs`
- `src-tauri/core/src/settings.rs` - `migrate_legacy`
- `src-tauri/core/src/settings.rs` - `move_config_files`
- `src-tauri/core/src/settings.rs` - `SettingsStore::patch`
