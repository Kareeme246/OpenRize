# `rize` CLI (`src-tauri/cli/`)

- `rize` asks the running app over `src-tauri/src/rpc.rs`; otherwise it opens the data itself through `openrize-core` (`src-tauri/core`), and never creates it.
- It ships inside the app on macOS and Windows and must also stay installable on its own (`install.sh` extracts it from the updater's `openrize.app.tar.gz`; there is no separate CLI asset).
- `src-tauri/cli/COMMANDS.md` lists every current and planned command and the Tauri command behind it; a PR that adds, changes or removes either side updates it.
