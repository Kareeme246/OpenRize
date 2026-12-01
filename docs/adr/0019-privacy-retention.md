# Private-window detail is erased after classification and never stored or learned from

Status: Accepted

Date: 2026-11-30

## Context

OpenRize captures window titles, URLs and domains to build and classify time entries. Some of that is sensitive: private browsing windows, URL query strings and fragments (search terms, sign-in and share tokens), command lines that may carry secrets. Time in a private window should still count, and classifying it well needs to see what was on screen once, but nothing durable (entries, the apps list, the search index, AI features, vectors, rules, the "Why" line, the WAL) may keep it. Browsers can report a window as private a little late. Deleted SQLite rows and FTS entries also leave old bytes behind unless care is taken.

## Decision

Capture and storage:

- `WindowSample::private` marks a private browsing window; its time counts. `WindowSample::for_storage` cuts every URL at its first `?` or `#` (`strip_url_detail`). Migration `STRIP_URLS_V16` did the same to stored addresses and ran FTS5 `secure-delete` and `optimize` so old index entries are gone too.
- If a window turns out to be private within `LATE_PRIVATE_MS` (15 s) of its segment opening, the open segment is the same window and is marked private (`mark_current_private`), and a site row first seen by that very segment is removed from `apps`.
- A private window is recorded in `apps` as the browser, never by its domain. Browser tabs are otherwise tracked per domain, ahead of the bundle id, and a failed `apps` upsert never stops the segment from being recorded.
- An excluded app takes effect immediately: the current segment is closed, so its time is never attributed to the previous app or billed.
- macOS `keeps_display_awake` reads only a power assertion's type, never its name. Windows `script_name` keeps only the one file name, class or module a host's command line runs; the rest of the line is dropped.
- Private segments never enter `segments_fts` (`PRIVATE_SEGMENTS_V14` triggers index only non-private rows), because the index keeps title trigrams until merged and erasing the title from `segments` would not erase it there.

Erasure (`src-tauri/core/src/activity/redact.rs`):

- `redact_private_detail` sets a private segment's title to `PRIVATE_TITLE` and clears its URL and domain once its entry is classified, approved or deleted, or after `BACKSTOP_MS`. The AI worker calls it right after each classification job; the hourly sweep calls it too.
- Its `WHERE` repeats the literals of the `idx_segments_private_detail` partial index, because SQLite only uses a partial index for a query that repeats its condition; that is what keeps the sweep cheap when nothing is due.
- The database runs with `PRAGMA secure_delete=ON`, and `scrub_wal` truncates the WAL after any erase (including a migration that erased detail at open). It never waits: if a reader holds the log it is skipped and a later checkpoint rewrites it.

AI and entries:

- `features::extract` builds `content` and `dominant` with `scrub_private`: a private window is only its app, with no title or domain, and is never the dominant key. These are what is stored, embedded, trained on and shown as the "Why" line. Only `text`, sent once to the model, may include private detail. The OpenAI-compatible request sets `"cache_prompt": false` so `llama-server` keeps none of it.
- When any segment is private, the pipeline replaces rule signals with a generic line (`Decision::hide_rule_details`) and writes no description from titles (`has_titles` never counts a private window).
- `build_entries` never puts a private window's title into an entry description (`SegmentInput::private`), since entries outlive segment detail.
- Project suggestions (`projects::discover`) skip private segments, so no private page is shown as evidence or stored as a rule.

Retention (`purge_older_than`):

- Every hourly sweep erases private detail that is due and entries deleted more than `DELETED_ENTRY_GRACE_MS` ago.
- With "Keep activity until" set (`days` > 0) it also deletes older segments and rollups and runs `PURGE_DERIVED`: breaks, entry embeddings (vector and the feature text reused as few-shot examples), a suggestion's signals and rationale (the verdict and confidence stay, since calibration and AI metrics count them and they hold no detail), event payloads other than undo/redo, and apps not seen since unless they carry a default or an exclusion. Each statement touches nothing on a second run.
- Time entries and their descriptions stay: they are the timesheet and what invoices are built from.

## Consequences

- Any new place that stores, embeds, learns from or displays captured text must use the scrubbed features, never the prompt text.
- The redaction query and `idx_segments_private_detail` must keep identical conditions, or the sweep falls back to a table scan.
- Changing FTS triggers must keep private rows out of `segments_fts`.
- The prompt server must never be allowed to cache prompts.

## Source

- `src-tauri/core/src/activity.rs` - `LATE_PRIVATE_MS`
- `src-tauri/core/src/activity.rs` - `PURGE_DERIVED`
- `src-tauri/core/src/activity.rs` - `ActivityStore::from_conn` (`scrub_wal` after migrations)
- `src-tauri/core/src/activity.rs` - `ActivityStore::tick` (excluded sample)
- `src-tauri/core/src/activity.rs` - `ActivityStore::tick` (late private window)
- `src-tauri/core/src/activity.rs` - `ActivityStore::purge_older_than`
- `src-tauri/core/src/activity.rs` - `ActivityStore::open` (apps upsert)
- `src-tauri/core/src/activity.rs` - `ActivityStore::mark_current_private`
- `src-tauri/core/src/activity/redact.rs` - module docs
- `src-tauri/core/src/activity/redact.rs` - `redact_private_detail`
- `src-tauri/core/src/activity/redact.rs` - `scrub_wal`
- `src-tauri/core/src/ai/arbiter.rs` - `Decision::hide_rule_details`
- `src-tauri/core/src/capture.rs` - `WindowSample::private`
- `src-tauri/core/src/capture.rs` - `WindowSample::for_storage`
- `src-tauri/core/src/entry_builder.rs` - `SegmentInput::private`
- `src-tauri/core/src/entry_builder.rs` - `generate_description` (`clean_title`)
- `src-tauri/core/src/migrations.rs` - `STRIP_URLS_V16`
- `src-tauri/core/src/migrations.rs` - `PRIVATE_SEGMENTS_V14`
- `src-tauri/core/src/projects.rs` - `discover` (private segment skip)
- `src-tauri/src/ai/features.rs` - `has_titles`
- `src-tauri/src/ai/features.rs` - `usage`
- `src-tauri/src/ai/features.rs` - `extract`
- `src-tauri/src/ai/openai.rs` - `body` (`cache_prompt`)
- `src-tauri/src/ai/pipeline.rs` - `label` (`any_private`)
- `src-tauri/src/ai/worker.rs` - `run_job` (`redact_private_detail`)
- `src-tauri/src/capture/macos.rs` - `keeps_display_awake`
- `src-tauri/src/capture/windows/identity.rs` - `script_name`
