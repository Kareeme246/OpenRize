# One rize protocol, answered by the same code in the app or in rize

Status: Accepted

Date: 2026-11-30

## Context

The `rize` CLI asks OpenRize questions and makes changes. Sometimes the app is running and owns the stores; sometimes it is closed and `rize` has to open the data itself. If the two paths ran different code they would drift, and an app and a `rize` from different builds could misread each other's messages. Scripts that use `--json` also need a stable answer format.

## Decision

- `src-tauri/core/src/protocol.rs` defines what `rize` asks (`Request`, `Operation`) and the envelope every answer comes back in (`Response`).
- `src-tauri/core/src/rpc.rs` answers a request from the stores with one function, `rpc::answer`. The running app calls it over IPC with a `Live` implementation, so windows update and it can open, quit and focus. With the app closed, `rize` calls it itself with no `Live`, holding the stores' lock (`state::lock_stores`) for that one request.
- References in a request are what the person typed (an id, a name or a short id); the answering side resolves them.
- `PROTOCOL_VERSION` is bumped on any incompatible change to an operation or its answer. `rpc::answer` rejects a request with another version as `INCOMPATIBLE`, so mismatched builds stop at the version check instead of misreading each other.
- `SCHEMA_VERSION` in `protocol.rs` versions the `--json` envelope: adding a field keeps it; removing or renaming one bumps it.

## Consequences

- A new CLI capability is an `Operation` handled in `rpc.rs`, not separate code in the app and in `rize`; behaviour that needs the running app goes through `Live`.
- Changing an operation or answer incompatibly without bumping `PROTOCOL_VERSION` lets mismatched builds misread each other.
- Removing or renaming an envelope field without bumping `SCHEMA_VERSION` breaks `--json` consumers.

## Source

- `src-tauri/core/src/protocol.rs` - module docs
- `src-tauri/core/src/protocol.rs` - `PROTOCOL_VERSION`
- `src-tauri/core/src/protocol.rs` - `SCHEMA_VERSION`
- `src-tauri/core/src/rpc.rs` - module docs
