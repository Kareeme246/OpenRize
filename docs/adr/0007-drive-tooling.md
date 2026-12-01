# Drive and screenshot tooling run isolated instances and act like a user

Status: Accepted

Date: 2026-11-30

## Context

Changes are verified by running the real app: `scripts/app-drive.sh` (macOS), `scripts/app-drive-windows.mjs` (Windows), `scripts/dev-screenshot.sh` and `docs/website-screenshots/capture.sh`. Several instances (from different worktrees or sessions) can run at once, next to the user's installed OpenRize. Facts the tools have to live with:

- Tauri scopes app data by the bundle identifier, but `settings.rs::config_dir()` is not identifier-scoped; it follows `XDG_CONFIG_HOME`.
- pnpm 12 re-execs itself in a new process group, so anything started through `pnpm` escapes the process group the tool tracks and kills.
- A screen-rectangle capture grabs whatever is on top, which is often another instance or the installed app.
- WebKit silently drops a direct `AXValue` write, and writing `.value` in the DOM bypasses React's `onChange`.
- A raw wry/AppKit window has no AppleScript dictionary: System Events exposes position and size but not a CGWindowID.
- Keystrokes are global, so focus can move to another app between raising a window and typing.
- On Windows, a running `.exe` cannot be overwritten, `tauri dev` kills its `beforeDevCommand` server when the app restarts, a restarted app has no identifier or port on its command line, a JSON argument does not survive `cmd.exe` quoting, Chromium treats an unfocused page as backgrounded and builds its accessibility tree lazily, and exiting while a socket is mid-close trips a libuv assertion.

## Decision

- Each instance gets its own identifier and config home: `com.offlinestudios.openrize.drive<port>` with `XDG_CONFIG_HOME` under the session directory. Both are required for isolation.
- On Windows, everything the tool deletes must match `IDENTIFIER_RE`; the real app's identifier never does. Stop refuses a session with a corrupted meta file before touching anything, so no batch is left half-stopped; a dry run reports the refusal instead. `app-drive.sh stop` does the same.
- The app and Vite are started without `pnpm`: through `node_modules/.bin` and `scripts/tauri.sh` on macOS, and through `node` running `tauri.js` and `vite.js` directly on Windows. On Windows Vite runs as its own process (`beforeDevCommand: null`).
- `session_pid` in `app-drive.sh` maps a session to the one process in its process group whose command line matches the dev binary path, so the mapping is exact with other instances running.
- On Windows only one live session per checkout is allowed; separate worktrees have their own target dirs. A session follows the app across restarts: it is alive while `tauri dev` runs, or while Vite and an app running this checkout's binary do (`sessionAlive`, `appProcesses`). The app pid recorded is the parent of the WebView2 browser that owns the session's debugging port. Stop also kills such restarted apps when no other live session exists, then sweeps orphans by command line, which `taskkill /T` cannot reach.
- Screenshots capture by window id (`screencapture -l<CGWindowID>`), never by rectangle. The id comes from CoreGraphics (`commandWindowId` in `scripts/ax-drive.js`, or a CoreGraphics lookup in the shell scripts). `dev-screenshot.sh` first brings the window to a known on-screen spot, since a restored position may be off-screen.
- Input acts like a user: fields are focused by a click (AXPress on macOS, a mouse click over CDP on Windows), then text is typed over a selection rather than written into the value. On macOS raising and typing happen inside one System Events block.
- Start waits for a laid-out webview, not just a live process: it polls the accessibility tree for a button, and reports a missing Accessibility grant instead of a window that never appears. On Windows the tree read is retried because the first read after enable can be a stub, and `Emulation.setFocusEmulationEnabled` is turned on before each action. The CDP client's `close()` waits for the socket to finish closing.
- `scripts/ax-drive.js` writes results to stdout and exits with a status through a bound `exit`, because JXA's `console.log` writes to stderr and there is no built-in `$.exit`; `app-drive.sh` relies on both.
- The `rize` passthrough sets `RIZE_APP` to a path that does not exist, so `rize app start` can never launch a second app.
- The website screenshot uses a 1492 x 937 pt window, composed at 2x with its shadow onto a 1604 x 1050 canvas at (56, 38) (`WIN_W`, `WIN_H`, `CANVAS_W`, `CANVAS_H`, `MARGIN_X`, `MARGIN_Y`), the framing the site has always used.
- `parseKeySpec` sends no `text` while Alt, Ctrl or Meta is held (CDP modifier bits 1, 2 and 4, hence `modifiers & 7`), because a shortcut types no character; Shift (8) still types.
- `commandWindowId` picks the process's on-screen window at layer 0 (`kCGWindowLayer === 0`), the layer of normal windows; the tray icon and window shadows sit on other layers.

## Consequences

- Dropping either the identifier or `XDG_CONFIG_HOME` override lets an instance read or write the user's real data or settings.
- Starting the app through `pnpm` leaves orphaned apps and Vite servers after stop.
- Window-id capture means screenshots work with other windows on top, but needs the Screen Recording grant.
- Changing the website framing constants changes every website screenshot.

## Source

- `docs/website-screenshots/capture.sh` - `WIN_W`
- `docs/website-screenshots/capture.sh` - `WINDOW_ID` lookup
- `scripts/app-drive-windows.mjs` - `IDENTIFIER_PREFIX`
- `scripts/app-drive-windows.mjs` - `appProcesses`
- `scripts/app-drive-windows.mjs` - `sessionAlive`
- `scripts/app-drive-windows.mjs` - CDP client `close`
- `scripts/app-drive-windows.mjs` - `withPage` (focus emulation)
- `scripts/app-drive-windows.mjs` - `axNodes` (retry loop)
- `scripts/app-drive-windows.mjs` - `startSession` (one live session check)
- `scripts/app-drive-windows.mjs` - `startSession` (`overrides`)
- `scripts/app-drive-windows.mjs` - `startSession` (tauri CLI spawn)
- `scripts/app-drive-windows.mjs` - `startSession` (`appPid` lookup)
- `scripts/app-drive-windows.mjs` - `stopSession` (restarted app kill)
- `scripts/app-drive-windows.mjs` - `stopSession` (orphan sweep)
- `scripts/app-drive-windows.mjs` - `cmdFill`
- `scripts/app-drive-windows.mjs` - `cmdStop` (refusal check)
- `scripts/app-drive-windows.mjs` - `cmdRize` (`RIZE_APP`)
- `scripts/app-drive.sh` - `session_pid`
- `scripts/app-drive.sh` - `cmd_start` (`overrides`)
- `scripts/app-drive.sh` - `cmd_start` (`scripts/tauri.sh dev` launch)
- `scripts/app-drive.sh` - `cmd_start` (readiness loop)
- `scripts/app-drive.sh` - `cmd_fill` (AXPress click)
- `scripts/app-drive.sh` - `cmd_fill` (System Events keystroke)
- `scripts/app-drive.sh` - `cmd_shot` (`window_id`)
- `scripts/app-drive.sh` - `cmd_stop` (refusal check)
- `scripts/ax-drive.js` - `exit` binding and `write`
- `scripts/ax-drive.js` - `commandWindowId`
- `scripts/dev-screenshot.sh` - `scripts/tauri.sh dev` launch (`DEV_PGID`)
- `scripts/dev-screenshot.sh` - `HAS_WINDOW` loop
- `scripts/dev-screenshot.sh` - `WINDOW_ID` lookup
- `scripts/app-drive-windows.mjs` - `parseKeySpec`
- `scripts/ax-drive.js` - `commandWindowId` (layer 0)
