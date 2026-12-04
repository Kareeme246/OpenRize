# Tiered on-device classification blended by an arbiter with calibrated confidence

Status: Accepted

Date: 2026-11-30

## Context

Every closed time entry gets a suggested category and project, entirely on the device. No single technique is good enough alone: explicit rules are certain but narrow, models trained on the user's own approvals improve with data, and a language model generalises but is slow, limited by a 4,096-token context, and sometimes unsure. A displayed confidence must mean something (a "90%" should be accepted about 9 times in 10), and auto-approval must not run ahead of evidence. Background learning must never cost battery or cause a stutter.

## Decision

Tiers (`src-tauri/src/ai/mod.rs`):

- The worker runs each closed entry through T0 rules, T1 personal (kNN over embedding vectors plus a Create ML classifier via the sidecar) and the one T2 language model `Settings::ai_llm` picks (Apple's via the sidecar, or a GGUF on the loopback `llama-server`). `engine_for` reports `full` (T0+T1+T2) when the language model is ready, `fallback` (T0+T1) when only the personal tier runs, else `rules`.
- T0 (`src-tauri/core/src/ai/rules.rs`): a hit is confidence 1.0. Each segment takes its most specific match (path/URL prefix > title > domain > app, then priority), and a rule decides the entry only when it covers at least `HIT_COVERAGE` of its active time. `load_rules` offers only rules for active projects, so a rule naming a completed or archived project sits out.
- Hints are rules: a project's `ai_hints` text becomes one `origin = 'hint'` rule per hint, replaced on save (`src-tauri/core/src/projects.rs`), so most assignments resolve before the model is asked. A category's `ai_hints` is not a column but is rendered from its hint rules' patterns.
- T1 embedder (`ActiveEmbedder`): Apple's NLEmbedding where the sidecar offers one, else the bundled GGUF. Bundled models are not a user choice, so this is decided in code, never by a setting. After the embedder changes, `reembed_if_due` re-embeds stale vectors in the background, oldest first, one batch per pass, only while idle on power.
- T1 personal classifier (`Personal.swift`): a Create ML `MLTextClassifier` trained on the user's approved entries, inline because it takes milliseconds; Rust decides when to retrain and whether to replace the model.

Features and prompts:

- `src-tauri/src/ai/features.rs` is the one deterministic rendering of an entry's segments. `text` goes to the language model; `content` drops the time and context lines, so same-work blocks embed close together, and feeds embedding, kNN and the classifier.
- `PROMPT_VERSION` is bumped on any prompt wording change; it is part of `model_version`.
- With more than `MAX_LLM_CATEGORIES` (or `MAX_LLM_PROJECTS`) choices, `shortlist` sends cold choices first (so new categories get a chance) and then the fast tiers' top picks, truncated to the limit.
- `few_shot` puts corrected neighbours first, since an entry the user had to fix is where the model needs the hint.
- Adaptive sampling: one model call normally, two more when it disagrees with the fast tiers or has nothing to check against, so vote share measures its certainty.

Arbiter and confidence:

- `src-tauri/core/src/ai/arbiter.rs` blends tier outputs into one value and confidence per field: a rule hit is 1.0, otherwise kNN, personal, LLM vote share and project mentions are weighted by how many labelled entries exist (`weights`). It also returns alternatives and signals.
- The "Why" line is built only from signals that actually fired (`Signal`), never from the model's own rationale.
- `calibration.rs` maps the raw score to the user's actual accept rate with isotonic regression (PAV with Laplace smoothing). Rule hits are neither calibrated nor used as samples.
- Until `COLD_START_OUTCOMES` (50) outcomes exist there is no curve and confidence is capped at `COLD_START_CAP` (0.90), below the default auto-accept threshold (95%).
- An auto-approved suggestion nobody corrected within `AUTO_TRUSTED_AFTER_MS` (24 h) counts as accepted, otherwise calibration would only hear about the wrong auto-approvals.
- `persist` saves suggestions and applies them in one transaction: unset fields prefill at `PREFILL_THRESHOLD`, only a template description is replaced, and the entry auto-approves only if auto-accept is on, every wanted field clears the threshold, and the user has not set a category or project.
- Every confidence Rust sends carries its band (`Band::of` in `src-tauri/core/src/ai/mod.rs`): `high` from `HIGH_THRESHOLD`, `medium` from `PREFILL_THRESHOLD`, otherwise `low`. Entries carry `categoryBand` and `projectBand`, suggestions carry `band`, so the UI labels and flags entries by the rule that prefilled them and holds no thresholds of its own; an entry needs the user when its weakest band is `low`.

Jobs and retraining:

- `ai::store::enqueue` queues or re-queues a job; a classify job moves a pending entry to `processing`. An embed job is skipped once the worker recorded there is no embedder (unknown still queues); this is read from the database because `rize` enqueues with the app closed.
- `retrain_if_due` retrains on "Retrain now", or when due (`RETRAIN_AFTER_LABELS` new labels, or any new one a day after the last attempt) and `power.rs` allows it: idle, on AC power and not in battery saver. "Retrain now" skips that gate.
- `retrain` trains on approved entries minus a 20% holdout and swaps the new model in only if it scores at least as well on that holdout. `in_holdout` is keyed on the entry id, so the old and new models are always compared on data neither trained on. Every attempt is versioned in `model_artifacts`.
- `src-tauri/src/ai/pipeline.rs` holds everything after the database reads; the worker and the golden-set benchmark both call `label`, so the benchmark measures exactly what ships.

## Consequences

- Prompt wording changes require a `PROMPT_VERSION` bump.
- New evidence must enter through the arbiter and appear in the "Why" line only as a fired signal.
- Lowering the auto-accept threshold to 90% or less lets capped cold-start suggestions auto-approve.
- Changes to classification logic belong in `pipeline::label` so the benchmark keeps measuring the shipped path.

## Source

- `src-tauri/core/src/ai/arbiter.rs` - module docs
- `src-tauri/core/src/ai/calibration.rs` - module docs
- `src-tauri/core/src/ai/mod.rs` - `COLD_START_OUTCOMES`
- `src-tauri/core/src/ai/mod.rs` - `Band`
- `src-tauri/core/src/ai/prompt.rs` - `PROMPT_VERSION`
- `src-tauri/core/src/ai/rules.rs` - module docs
- `src-tauri/core/src/ai/store.rs` - `AUTO_TRUSTED_AFTER_MS`
- `src-tauri/core/src/ai/store.rs` - `enqueue`
- `src-tauri/core/src/ai/store.rs` - `load_rules`
- `src-tauri/core/src/models.rs` - `Category::ai_hints`
- `src-tauri/core/src/models.rs` - `Signal`
- `src-tauri/core/src/projects.rs` - module docs
- `src-tauri/src/ai/features.rs` - module docs
- `src-tauri/src/ai/mod.rs` - module docs
- `src-tauri/src/ai/mod.rs` - `engine_for`
- `src-tauri/src/ai/pipeline.rs` - module docs
- `src-tauri/src/ai/pipeline.rs` - `MAX_LLM_CATEGORIES`
- `src-tauri/src/ai/pipeline.rs` - `label` (adaptive sampling)
- `src-tauri/src/ai/pipeline.rs` - `shortlist`
- `src-tauri/src/ai/pipeline.rs` - `few_shot`
- `src-tauri/src/ai/power.rs` - module docs
- `src-tauri/src/ai/worker.rs` - `ActiveEmbedder`
- `src-tauri/src/ai/worker.rs` - `reembed_if_due`
- `src-tauri/src/ai/worker.rs` - `retrain_if_due`
- `src-tauri/src/ai/worker.rs` - `retrain`
- `src-tauri/src/ai/worker.rs` - `persist`
- `src-tauri/src/ai/worker.rs` - `in_holdout`
- `src-tauri/swift/Sources/openrize-ml/Personal.swift` - `PersonalModels`
