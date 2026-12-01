# rize reaches the app over a same-user local endpoint with bounded I/O

Status: Accepted

Date: 2026-11-30

## Context

The `rize` CLI talks to the running app through a local endpoint (`src-tauri/core/src/ipc.rs`). That endpoint can change the user's data, so only the same user may use it, and other users on the machine must not be able to impersonate either side. A stalled or malicious peer must not hang the app or `rize`, and a flood of connections must not exhaust the app. Windows named pipe names are global and first-come, Windows paths are case-insensitive, and an elevated process's own token cannot be opened.

## Decision

- Each platform file exposes the same items: `ipc/unix.rs` uses a Unix-domain socket in a private (0700), user-owned directory; `ipc/windows.rs` uses a local named pipe only its owner can open (`OWNER_ONLY` security descriptor; the pipe is created first-instance and rejects remote clients). Both ends check that the peer runs as the same user, because on Windows pipe names are global.
- Every data directory (the installed app, a dev instance) gets its own endpoint, named from a hash of its path (`key`). On Windows, `on_disk_form` uses the spelling the file system reports (casing, no trailing separator, no `.`/`..` or 8.3 names), and a missing tail keeps its own spelling; folders already in that form hash as before, so an older `rize` still finds a newer app.
- `Endpoint::listen` may only be called by the process holding the stores' lock, so a leftover endpoint is always stale; on Unix a leftover socket owned by the user is removed before listening.
- On Windows the pipe name can be taken first by anyone; `serve` keeps retrying every `LISTEN_RETRY` and gets the endpoint back once the holder lets go.
- `TIMEOUT` (30 s) bounds each read and write on both sides. The app reads a whole request and writes a whole answer within one deadline (`Timed`), because a per-read timeout alone lets a peer sending a byte at a time hold a thread as long as the largest frame takes. Named pipes have no I/O timeouts; there current-user-only access keeps a stalled peer out and `MAX_CONNECTIONS` bounds one.
- The app answers at most `MAX_CONNECTIONS` (8) requests at once; `rize` sends one per run, so more is a flood and the rest wait to be accepted.
- On Windows, who the client is can only be asked after it has sent something, so `respond` checks `client_allowed` after reading the request. `client_allowed` impersonates the pipe client and compares its user at any elevation, because impersonation yields a token this process can always query.
- In `exchange`, a failed write is not final: a server that refuses the connection answers and hangs up, so `rize` still reads the waiting answer.
- `Address::new` on Unix refuses a socket path of 104 bytes or more: `sockaddr_un` holds 104 bytes on macOS (108 on Linux), so a longer path could not be bound.
- `token_user` on Windows reads `TOKEN_USER` into a `Vec<u64>`, not a byte buffer, so the buffer is aligned for the structure's pointer field.

## Consequences

- Any new transport must keep the same-user checks on both ends and bounded I/O.
- Changing `key` or `on_disk_form` changes endpoint names and breaks `rize`/app version compatibility.
- Calling `listen` without the stores' lock could delete a live app's socket.

## Source

- `src-tauri/core/src/ipc.rs` - module docs
- `src-tauri/core/src/ipc.rs` - `TIMEOUT`
- `src-tauri/core/src/ipc.rs` - `MAX_CONNECTIONS`
- `src-tauri/core/src/ipc.rs` - `Endpoint::listen`
- `src-tauri/core/src/ipc.rs` - `exchange`
- `src-tauri/core/src/ipc.rs` - `serve_retrying`
- `src-tauri/core/src/ipc.rs` - `Timed`
- `src-tauri/core/src/ipc.rs` - `unsupported`
- `src-tauri/core/src/ipc.rs` - `on_disk_form`
- `src-tauri/core/src/ipc/unix.rs` - module docs
- `src-tauri/core/src/ipc/unix.rs` - `Address::listen`
- `src-tauri/core/src/ipc/windows.rs` - module docs
- `src-tauri/core/src/ipc/windows.rs` - `Service::accept`
- `src-tauri/core/src/ipc/windows.rs` - `client_allowed`
- `src-tauri/core/src/ipc/unix.rs` - `Address::new`
- `src-tauri/core/src/ipc/windows.rs` - `token_user`
