# The AI chat proposes rize commands from copied words and Rust decides every value

Status: Accepted

Date: 2026-12-08

## Context

The AI page lets a person type "log a session of 40 minutes on the Cupboard project yesterday afternoon" instead of filling in Add time. A language model is then changing the person's own records. Probes of Apple's on-device model (December 2026) showed that when it fills typed fields freely it invents start times and lengths and maps an unknown project onto a real one, but when it only copies words from the message, every invented value is text the person did not type, which code can check. The owner also wants the app, `rize` and the model to share one command interface, so that a later model, the CLI and the app stay in step, and wants the model kept swappable.

## Decision

- The model answers with one `rize` command and its arguments: `entries add` (with `project`, `for`, `when` and `description`), `timers start` or `timers pause` (with `timer`), or one of the refusals `change entries`, `question`, `several` and `other`. Every argument must be words copied from the message. The prompt holds the fixed instructions and the message only: no projects, timers, entries or dates (`openrize_core::ai::chat::prompt`, versioned by `CHAT_PROMPT_VERSION`).
- It runs as a short agent loop of at most `MAX_TURNS` answers. Rust checks each answer (`chat::assess`): an argument whose words are not in the message, an unknown command, or a command missing the words it needs is returned to the model as an AXI-style `error:`/`help:` pair and it answers again. Arguments that still fail are dropped, never used. Only the arguments the chosen command takes are checked, and `none` or `null` count as empty, as `none` does in `rize`.
- Rust then decides every value with fixed rules (`chat::plan`): projects and timers resolve with `rize`'s own rules (id, exact name, unique prefix; `matching` in `rpc.rs`), and a near miss is offered as "Did you mean", never applied. Times follow a fixed table (`chat::when`) against the clock at send time; an hour without am or pm offers both readings, and a part of the day with a length places the entry in that part's first free stretch, labelled as placed. The category is the one most of the project's approved entries use. Anything that cannot be traced to typed words is a "needs you" field, never a value.
- Every action is shown on a card in the thread and confirmed by the person; the card can be edited field by field and is checked again in Rust (`chat::check`). A logged entry is created pending (`review: true`, `rize entries add --pending`).
- The card's dry run and the apply both run the real `rize` operation through `rpc::answer`: `Preview` of `EntryCreate`, `TimerStart` or `TimerPause`, then the operation itself. `Preview` of `EntryCreate` runs the store's create in a savepoint and rolls it back, reporting the minutes it would take from other entries or the `LOCKED` refusal. The card shows the equivalent `rize` command line.
- The parse sits behind the `Provider` boundary (`Provider::parse`): Apple's model through the sidecar's guided generation (its `classify` method, which already takes any field schema), or a local GGUF through `json_schema`. The AI worker owns the model processes, so a chat request waits in `AiRuntime` and is served before the next classification job.

## Consequences

- A new chat action is a new `rize` operation plus its `Preview` arm, not a private action type.
- Changing what the model is asked bumps `CHAT_PROMPT_VERSION`.
- Typed messages are never stored; the thread lives only in the page's memory.
- `--dry-run` now also previews `rize entries add`, `rize timers start` and `rize timers pause` (ADR 0016's list grew).

## Source

- `src-tauri/core/src/ai/chat.rs` - `prompt`, `converse` (the agent loop), `assess`, `plan`, `check`
- `src-tauri/core/src/ai/chat/when.rs` - `read`
- `src-tauri/core/src/rpc.rs` - `Context::preview`
- `src-tauri/src/chat.rs` - the Tauri commands that run the loop, the dry run, apply and undo
- `src/pages/Ai.tsx`
