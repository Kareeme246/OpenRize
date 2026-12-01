# Only the live session is rebuilt; closed entries are frozen

Status: Accepted

Date: 2026-11-30

## Context

The entry builder turns captured segments into sessions, and capture runs continuously, so entries are rebuilt again and again. If closed entries were re-segmented on every rebuild, ids would change and user edits, approvals and links would be lost. Hand-made entries have no segments to rebuild from. A live session's description is only a placeholder until it closes.

## Decision

- `build_entries` (`src-tauri/core/src/entry_builder.rs`) folds segments into sessions, one reviewable entry each. Only a gap over the short-break threshold splits a session. The live last session is `building`, closed ones are `pending`, and sessions under the minimum length are dropped. Frozen entries (kept or user-deleted) are never rebuilt, so ids stay stable.
- `ActivityStore::rebuild_range` re-runs the builder over a range, re-segmenting only the open (`building`) entry. It loads every entry touching the range, deleted ones included (their time stays unassigned), plus any entry owning a segment in the range, because those segments are theirs and not free to build into a new session. It returns whether anything a view shows changed, as opposed to the open entry merely growing.
- An open entry whose segments all moved elsewhere no longer exists and is removed for good (`history::Stash::take`), not marked deleted, because a tombstone would keep its span empty and that span is still tracked time.
- Setting the live session's start or end says when it really ran: it becomes `pending` (closed) there, and capture carries on in a new session (`patch_time_entry`).
- `merge_time_entries` merges the secondary into the primary, which keeps its id and fields. Merging into the live session keeps it recording only when both are captured (`source = "auto"`) sessions; a hand-made entry cannot be rebuilt, so otherwise the live session closes now and recording carries on in a new one.
- `settle_live` (`history.rs`) runs when an entry becomes live again: a newer live session with nothing between them is folded into it, otherwise the entry is closed. It returns whether the entry is still live.
- `describe_closed` gives a closed entry that still has a template description the one the builder would have written; a live session is only "Untitled session" until it closes.

## Consequences

- Code must not expect closed entries to change when segments change; only the `building` entry follows capture.
- There is at most one live session at any time.
- Editing a live entry's times always ends it.

## Source

- `src-tauri/core/src/activity.rs` - `patch_time_entry` (`was_live`)
- `src-tauri/core/src/activity.rs` - `rebuild_range`
- `src-tauri/core/src/activity.rs` - `rebuild_range` (`existing`)
- `src-tauri/core/src/activity.rs` - `rebuild_range` (stale open entries)
- `src-tauri/core/src/activity/history.rs` - `settle_live`
- `src-tauri/core/src/activity/history.rs` - `merge_time_entries`
- `src-tauri/core/src/activity/history.rs` - `merge_into` (`keep_live`)
- `src-tauri/core/src/activity/history.rs` - `describe_closed`
- `src-tauri/core/src/entry_builder.rs` - `build_entries`
