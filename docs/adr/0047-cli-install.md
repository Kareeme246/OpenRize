# The bundled rize is kept on PATH at every launch without replacing anything

Status: Accepted

Date: 2026-11-30

## Context

The app ships the `rize` CLI next to its own executable, and users expect to type `rize` in a shell. A link or PATH entry set up once can be removed later, so it has to heal itself. But the app must never break the user's shell setup: a file or a link at the install location may belong to something else, the Windows user PATH may be stored in a form that cannot be read and written back exactly, and dev and drive builds run on a developer's own machine. A build folder, a mounted disk image and an App Translocation copy are not installs: a link into one would dangle, or name whatever is mounted there next.

## Decision

- `cli_install::install_bundled_cli` runs at every launch. On macOS it keeps `~/.local/bin/rize` as a symlink to the `rize` bundled next to the app executable; on Windows it keeps the app's folder on the user PATH; elsewhere nothing is installed.
- Both platforms return immediately in debug builds, so dev and drive builds never write the developer's real link or PATH.
- macOS `is_installed` rejects an executable under `/Volumes`, under a `target` folder, or in an `AppTranslocation` copy. Windows `is_installed` rejects one under a Cargo `target` folder, so release builds run from there are skipped too.
- On macOS, an existing link is replaced only when it points into an `openrize.app` bundle (`is_app_link`); a regular file or a link to anything else is left alone and the reason is logged. The new link is created under a temporary name and renamed into place.
- On Windows, the installer's NSIS `POSTINSTALL` hook (`src-tauri/windows/hooks.nsh`) runs `rize install-path` once; the launch check (on a `rize-path` thread) adds the entry back if it was removed, through `openrize_core::user_path::ensure_folder`.
- `user_path::edit` treats only a missing `Path` value as an empty PATH. A value that is not `REG_SZ`/`REG_EXPAND_SZ`, or whose text `stored_text` cannot read exactly (an unpaired surrogate or an embedded NUL does not survive the round trip), is left unchanged and reported as an error.

## Consequences

- The PATH and link are self-healing but never forced: removing the user's own `rize` or rewriting an unreadable PATH is not allowed, even if it means `rize` is not on PATH.
- Writing over a PATH that could not be read exactly would replace the user's whole PATH with this one folder.
- Dropping the debug or `target` checks lets development runs point the developer's real `rize` at a build folder.

## Source

- `src-tauri/core/src/user_path.rs` - `stored_text`
- `src-tauri/core/src/user_path.rs` - `edit`
- `src-tauri/src/cli_install.rs` - module docs
- `src-tauri/src/cli_install/macos.rs` - module docs
- `src-tauri/src/cli_install/macos.rs` - `install_bundled_cli`
- `src-tauri/src/cli_install/macos.rs` - `is_installed`
- `src-tauri/src/cli_install/windows.rs` - module docs
- `src-tauri/src/cli_install/windows.rs` - `install_bundled_cli`
