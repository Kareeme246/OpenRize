# One language model at a time behind a Provider, never swapped on the user's behalf

Status: Accepted

Date: 2026-11-30

## Context

Two kinds of language model can label time: Apple's on-device Foundation Model (macOS 26+, through the `openrize-ml` Swift sidecar) and a GGUF model on the app's own `llama-server` on loopback. Users choose which one runs, and silently substituting another model would change results and what runs on their machine. Model output is untrusted text. Stored suggestions record which models produced them in `model_version`, so that string's format is effectively persisted data. The sidecar also hosts the Create ML personal classifier and must start even on macOS versions without Foundation Models. GPU offload can fail on some machines.

## Decision

Provider model:

- Every model the engine can call sits behind one `Provider` trait (`src-tauri/src/ai/provider.rs`). Exactly one LLM is active at a time. The kNN embedder is held separately, so switching LLMs never touches stored vectors.
- `AiLlm` (`Apple`, `Local`, `None`) in `src-tauri/core/src/settings.rs` chooses it; Apple's model exists only on a Mac (the default is `Apple` on macOS, `None` elsewhere). `Worker::llm` asks only the model `ai_llm` names; when it is not ready the job runs on rules and the personal model instead of falling back to another LLM.
- `openai.rs` talks to any OpenAI-compatible chat server using only the request subset every such server accepts, so a later bring-your-own endpoint is one more `Endpoint` variant. Its client is blocking because the AI worker is a plain thread.
- `apple.rs` wraps Apple's model as a `Provider` over the sidecar. The personal classifier stays Apple-only, so the worker reaches it through `sidecar_mut`.
- Rust owns the classification prompt and the counting for every provider. `prompt::build` writes the instructions and prompt, and `prompt::fields` lists the answer fields with their descriptions and allowed names. The local provider turns those into a JSON schema; the sidecar's `classify` receives them as they are and only runs Apple's model, returning each sample's raw answers. Both providers map answers to ids with `prompt::sample_from` and count votes with `prompt::tally`: an unknown category is no vote, and an unknown project, or "No project", is a vote for no project. `PROMPT_VERSION` therefore describes what either model was asked.

Untrusted output:

- `prompt::json_schema` builds the `response_format: json_schema` schema (name `ActivityLabel`, strict), kept OpenAI strict-mode compatible: flat, all keys required, no extra properties. Category and project are enums of the live choices.
- `prompt::parse_reply` never trusts the server: it takes the first balanced JSON object (surrounding prose or a code fence is fine) and errors only when none can be parsed.
- On Apple, `Language.swift` uses guided generation with a `DynamicGenerationSchema` built from the fields Rust sends, restricting each field with choices to those names, so the model cannot name something that does not exist.

Recorded versions:

- `model_version` (`worker.rs`) is `<llm> emb:<embedder> pm:<artifact> cal:<artifact>`, or `rules-only cal:<artifact>` when there is no embedder and no local model. Apple's `fm:` LLM tag (`ProviderId::tag`) and its `r<revision>` embedder version (`ActiveEmbedder::version`) are stored on every older suggestion and must not change; the bundled embedder records its pinned identity.

Runtime and sidecar:

- `start_with_fallback` (`runtime.rs`) tries full GPU offload first, then retries once on the CPU and reports that (`DeviceReason::GpuFailed`) rather than doing it silently. `prefer_cpu` skips a GPU attempt that already failed for this model.
- The sidecar (`sidecar.rs`) is spawned lazily, speaks JSON lines over stdio, is restarted with backoff after a crash and is stopped after ten idle minutes (`IDLE_STOP_AFTER`). Each line is one envelope: `{"id", "m", "p"}` in, `{"id", "r"}` or `{"id", "e"}` out (`Protocol.swift`). The sidecar is stateless apart from model caches; Rust owns all user data.
- `Entry.swift` keeps a private duplicate of the real stdout for replies and points fd 1 at stderr, because frameworks such as Create ML print to fd 1.
- `Package.swift` weak-links `FoundationModels`, so the same binary starts on macOS 14/15, where the sidecar reports the LLM as unsupported and serves T1 only.

## Consequences

- A new model source means a new `Provider` (or `Endpoint`), not special cases in the worker.
- The `fm:` and `r<revision>` forms are frozen; changing them would split history.
- Anything printed to stdout inside the sidecar would corrupt the protocol if the fd juggling were removed.
## Source

- `src-tauri/core/src/ai/prompt.rs` - `json_schema`
- `src-tauri/core/src/ai/prompt.rs` - `parse_reply`
- `src-tauri/core/src/settings.rs` - `AiLlm`
- `src-tauri/src/ai/apple.rs` - module docs
- `src-tauri/src/ai/openai.rs` - module docs
- `src-tauri/src/ai/provider.rs` - module docs
- `src-tauri/src/ai/provider.rs` - `ProviderId::tag`
- `src-tauri/src/ai/runtime.rs` - `start_with_fallback`
- `src-tauri/src/ai/sidecar.rs` - module docs
- `src-tauri/src/ai/worker.rs` - `ActiveEmbedder::version`
- `src-tauri/src/ai/worker.rs` - `Worker::llm`
- `src-tauri/src/ai/worker.rs` - `model_version`
- `src-tauri/swift/Package.swift` - `linkerSettings` (weak `FoundationModels`)
- `src-tauri/swift/Sources/openrize-ml/Entry.swift` - `protocolFd`
- `src-tauri/swift/Sources/openrize-ml/Language.swift` - `Language`
- `src-tauri/core/src/ai/prompt.rs` - `fields`, `sample_from`, `tally`
- `src-tauri/swift/Sources/openrize-ml/Protocol.swift` - `Envelope`
