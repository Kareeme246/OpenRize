# Bundle a pinned llama-server and embedder whose identity build.rs fixes

Status: Accepted

Date: 2026-11-30

## Context

Local AI runs on `llama-server` (llama.cpp) and a small embedding model, both shipped inside the app. Results depend on the exact runtime build: the golden-set benchmark was run against one specific llama.cpp build. Every stored vector carries a tag naming the embedder that produced it, so the file that ships and the tag written next to vectors must never disagree, or vectors from different models would be compared as if they were the same.

## Decision

- `LLAMA_BUILD` in `src-tauri/build.rs` pins the one llama.cpp build (`b11146`) the golden-set benchmark ran on. It is bumped only together with a re-run of that benchmark.
- `stage_llama_server` stages the pinned runtime at build time, so it is never fetched at run time: `binaries/llama-server-<triple>` (an `externalBin`) and `binaries/llama-runtime-<os>/` (dylibs or DLLs plus the license), which `tauri.macos.conf.json` and `tauri.windows.conf.json` ship beside it. Archives are checked against the SHA-256 in `LlamaAsset`.
- The embedder (`EMBEDDER`, an `EmbedderAsset`) is `bge-small-en-v1.5` as Q8_0 GGUF, which the runtime pools with CLS and normalises, so cosine similarity is meaningful. It is MIT licensed, pinned to a Hugging Face commit, and verified by SHA-256 like the runtime (`stage_embedder`).
- `build.rs` exports the embedder's file name and identity as `OPENRIZE_EMBEDDER_FILE` and `OPENRIZE_EMBEDDER_TAG` (`EmbedderAsset::tag`, `<id>@r<revision>-<sha8>`). It sets them for every target, because the constants that read them are compiled even where nothing is staged.
- `src-tauri/src/ai/embedder.rs` takes `IDENTITY` and `RESOURCE` from those variables with `env!`, so the file, its hash and the tag on every vector come from one place.

## Consequences

- Changing the embedder means editing `EMBEDDER` only; the tag changes with its revision and hash, which marks existing vectors as from a different model.
- Upgrading llama.cpp requires re-running the golden-set benchmark first, then updating `LLAMA_BUILD` and both asset hashes together.
- A hash mismatch fails the build rather than bundling an unverified file.

## Source

- `src-tauri/build.rs` - `main` (`OPENRIZE_EMBEDDER_FILE` / `OPENRIZE_EMBEDDER_TAG`)
- `src-tauri/build.rs` - `LLAMA_BUILD`
- `src-tauri/build.rs` - `stage_llama_server`
- `src-tauri/build.rs` - `EmbedderAsset`
- `src-tauri/src/ai/embedder.rs` - `IDENTITY`
