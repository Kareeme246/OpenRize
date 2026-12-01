# Corrections, splits and edits feed AI learning as verdicts

Status: Accepted

Date: 2026-11-30

## Context

Each AI suggestion carries an outcome (for example `accepted`, `auto`, `changed`) that calibration and retraining learn from. Users change entries after the fact: they re-categorize approved entries, split entries, and undo or redo. If those actions did not update outcomes, the AI would keep counting as right a suggestion the user later corrected, re-classify work it already labelled, or have its newer verdicts overwritten by an old undo.

## Decision

- `ai::store::record_edit` runs after every entry patch (`patch_time_entry`). When an entry's category or project moves away from the value of an `accepted` or `auto` suggestion, that suggestion becomes `changed`. Re-categorizing an already approved entry is therefore a correction.
- Undo and redo restore suggestion outcomes for learning feedback only, with a compare-and-set (`WHERE ... AND outcome IS ?4`), so a suggestion the AI has since replaced keeps its newer outcome.
- Splitting an entry copies its suggestions to the second half (`copy_suggestions`): both halves are the same work, so the second is not classified all over again.

## Consequences

- Any new way of changing an entry's category or project must call `record_edit`, or corrections go unlearned.
- Undo can never roll back an outcome the AI has written since.

## Source

- `src-tauri/core/src/activity.rs` - `patch_time_entry` (`record_edit`)
- `src-tauri/core/src/activity/history.rs` - `Edit::apply` (suggestion outcomes)
- `src-tauri/core/src/activity/history.rs` - `split_at` (`copy_suggestions`)
- `src-tauri/core/src/ai/store.rs` - `record_edit`
