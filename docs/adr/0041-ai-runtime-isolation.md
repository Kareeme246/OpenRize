# The local model runtime is isolated: loopback, keyed, empty environment, tied to the app

Status: Accepted

Date: 2026-11-30

## Context

The local model runs as a separate native process, `llama-server`, that listens on a TCP port. Anything else on the machine could try to reach that port, hold it first, or read what the server is sent. The server also reads a `LLAMA_ARG_*` environment variable for every option missing from its command line, MCP stdio servers among them, so an inherited variable could run a command under the app's identity. If the app crashes, an orphaned server would keep using memory and CPU. Prompt text includes window titles and sites, which are whatever a web page or document chose to call itself. A model file is chosen by the user and handed to a native parser.

## Decision

- `llama-server` binds `127.0.0.1` on a port found by binding port 0 and releasing it (`LlamaServer::start`). Another process could take the port in between; then our child never prints that it is listening, so `wait_healthy` never trusts that port.
- Each launch gets a random API key, passed through `--api-key-file` in a 0700 directory with a 0600 file (`write_key_file`) so it never shows in the process list. The directory is removed as soon as the health wait ends.
- `wait_healthy` polls `/health` without the key and requires both a success answer and our own child's "listening on" line on stderr. An answer alone does not show who gave it, so the key and the prompts go nowhere until the child reports the port as its own.
- The server runs with `--no-webui`, `--no-slots`, `--cache-ram 0` and `--cors-origins none`: no web UI, no slot inspection, no prompts kept after their request, and no browser page allowed to read a reply.
- Every HTTP client to it (`embedder.rs`, `openai.rs`, `wait_healthy`) uses `no_proxy()` and `redirect::Policy::none()`.
- Every AI child starts from `spawn::command`, which clears the environment and keeps only `KEPT`: nothing on macOS; on Windows `SystemRoot`, `SystemDrive`, `windir`, `TEMP`, `TMP`, `USERPROFILE` and `LOCALAPPDATA`, which Winsock, the GPU driver and temporary and per-user files need.
- `ai/guard.rs` keeps the server below normal priority and from outliving the app, even after a crash. Windows puts it in a kill-on-close Job Object. macOS has none, so the app re-executes itself with `WATCHDOG_FLAG` (`--llama-watchdog`, handled by `run_llama_watchdog` in `lib.rs`); the watchdog sleeps in `kevent` on both pids' exit events, costing no wakeups, and kills the server if the app goes.
- `guard::attach` runs after spawn; if it fails, the caller kills the child, since an unguarded server could outlive the app.
- `check_gguf` rejects anything that is not a regular file starting with the `GGUF` magic. It is no integrity check: a model file is trusted like any other program the user chose to run.
- `RuntimeManager` starts the server on demand, retries once on the CPU when the GPU backend fails (`start_with_fallback`), and stops it when idle.
- Titles and sites go through `as_data` in `ai/features.rs` before they enter the prompt: control characters become spaces, whitespace is collapsed to one line, and double quotes become single quotes. Titles are then wrapped in double quotes, so a title cannot end its quote and add lines that read as prompt structure.

## Consequences

- A new HTTP client to a local server must keep `no_proxy()` and the no-redirect policy.
- A new AI child process must be built with `spawn::command`, never `Command::new`. Adding a variable to `KEPT` widens what a child can be steered by.
- Sending the key, or trusting the port, before the child reports listening would hand prompts to whoever holds the port.
- Dropping a `llama-server` flag or the guard re-opens the matching exposure.
- `check_gguf` only keeps obvious non-models away from the parser; it gives no protection against a malicious model file.

## Source

- `src-tauri/src/ai/embedder.rs` - `Embedder::new`
- `src-tauri/src/ai/features.rs` - `as_data`
- `src-tauri/src/ai/guard.rs` - module docs
- `src-tauri/src/ai/guard.rs` - `attach`
- `src-tauri/src/ai/guard/macos.rs` - module docs
- `src-tauri/src/ai/openai.rs` - `OpenAiProvider::new`
- `src-tauri/src/ai/runtime.rs` - module docs
- `src-tauri/src/ai/runtime.rs` - `LlamaServer::start`
- `src-tauri/src/ai/runtime.rs` - `LlamaServer::start_on`
- `src-tauri/src/ai/runtime.rs` - `LlamaServer::wait_healthy`
- `src-tauri/src/ai/runtime.rs` - `check_gguf`
- `src-tauri/src/ai/spawn.rs` - module docs
- `src-tauri/src/ai/spawn.rs` - `KEPT`
