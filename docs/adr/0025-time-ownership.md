# One owner per minute

Status: Accepted

Date: 2026-11-30

## Context

Time entries are built from captured activity, and users can also drag, resize, merge, undo and create entries by hand, all while capture keeps recording into a live session. Without a rule, two entries can end up holding the same minutes, so time is counted twice and the live session can keep growing into time the user has already given to another entry.

## Decision

- Every minute has at most one owner. When an entry gains minutes it claims them and other entries give them up (`src-tauri/core/src/activity/claim.rs`); an approved entry refuses the change instead (`ensure_no_approved_overlap`). Only ownership of captured activity changes, and it is recorded in the change's `Edit` so undo restores it.
- An edit wins only the minutes it gains (`claim::gained` against what the entry already held). Minutes the entry already held are not in dispute, so an overlap that was there before is left alone.
- `ActivityStore::update_time_entries` refuses to set the start or end of more than one entry at a time; entries given the same times would each claim the others' minutes and the last would swallow the rest.
- A merge spans both entries, so it owns the gap between them; any other entry in that gap gives those minutes up (`merge_into`).
- `holders` finds the entries holding a range. A live entry holds through the end of its activity (to now if a segment is open) plus the moment it is about to record, so a claim past now closes it where the claim begins; `rebuild_range` fences its growth after that.
- `close_capture_before` cuts the segment capture is writing at the claim's end when it began inside the claim.
- Undo and redo end with `settle_overlaps`: no two entries share time they did not share before. A restored entry keeps contested time and the other gives it up, or the step is refused when that entry is approved. In `reclaim`, each entry claims for itself, so an entry the same edit trimmed that the live session has since grown back into gives that up too.
- Capture respects ownership:
  - `release_live_tail` cuts a segment still being written for a session the user closed at that entry's end; what it records after belongs to the next session.
  - `release_unowned_tail` does the same for an unowned segment that began inside a closed entry (for example a hand-made entry dragged over the live session), once the clock passes the entry's end.
  - `fence_live_session` cuts the live session where a closed entry dragged out past now begins, so it never records into time another entry holds.
  - In `build_entries`, a segment counts as already accounted for when it is linked to a frozen entry or, unlinked, lies inside a frozen entry's span (`belongs_to_frozen`); a segment another entry owns is that entry's. A session is also split where a frozen entry holds time between segments (`holds_time_between`), so capture never starts a session inside time an entry already holds, even a manual one.

## Consequences

- Every operation that changes entry times must go through `claim` (or `settle_overlaps` in history), not write `started_at`/`ended_at` directly.
- Approved entries can block an edit that would take their minutes; the edit fails with `LOCKED` rather than silently overlapping.
- Overlaps that existed before an edit are tolerated, so existing data is never rewritten just because it overlaps.

## Source

- `src-tauri/core/src/activity.rs` - `update_time_entries` (one entry at a time)
- `src-tauri/core/src/activity.rs` - `patch_time_entry` (`claim::gained`)
- `src-tauri/core/src/activity.rs` - `release_live_tail`
- `src-tauri/core/src/activity.rs` - `release_unowned_tail`
- `src-tauri/core/src/activity.rs` - `fence_live_session`
- `src-tauri/core/src/activity/claim.rs` - module docs
- `src-tauri/core/src/activity/claim.rs` - `holders`
- `src-tauri/core/src/activity/claim.rs` - `close_capture_before`
- `src-tauri/core/src/activity/history.rs` - `reclaim`
- `src-tauri/core/src/activity/history.rs` - `settle_overlaps`
- `src-tauri/core/src/activity/history.rs` - `merge_into` (gap claim)
- `src-tauri/core/src/entry_builder.rs` - `belongs_to_frozen`
- `src-tauri/core/src/entry_builder.rs` - `belongs_to_frozen` (span check)
