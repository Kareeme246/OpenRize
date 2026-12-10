# Destructive rize commands confirm on a terminal and preview with --dry-run

Status: Accepted

Date: 2026-11-30

## Context

Some `rize` commands reset, delete or rebuild data. A person at a terminal should be asked first, but a script must never hang on a prompt nor delete by accident. Users also need a way to see what such a command would change before running it.

## Decision

- `confirm` in `src-tauri/cli/src/main.rs` asks `[y/N]` only when stdin and stderr are both terminals. Anywhere else, only `--yes` goes ahead; without it the command fails and asks for `--yes`.
- A dry run (`--dry-run`) never asks: it changes nothing. A destructive command sends `Operation::Preview` wrapping the operation instead of the operation itself.
- `Operation::Preview` (`src-tauri/core/src/protocol.rs`) reports what the wrapped operation would change, without changing anything. Operations `rize` confirms (timer resets and deletes, entry deletes, rebuilds and the like) can be previewed, and so can the three the AI page proposes (`entries add`, `timers start`, `timers pause`, ADR 0062); any other operation, or a preview of a preview, is `INVALID_ARGUMENT` (`Context::preview` in `src-tauri/core/src/rpc.rs`).

## Consequences

- A new destructive command must call `confirm` and go through `destructive`, and needs a `preview` arm in `rpc.rs` for `--dry-run` to work.
- Scripts that run destructive commands must pass `--yes`.

## Source

- `src-tauri/cli/src/main.rs` - `run` (`confirm` closure)
- `src-tauri/cli/src/main.rs` - `confirm`
- `src-tauri/core/src/protocol.rs` - `Operation::Preview`
