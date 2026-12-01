# Undo history lives in memory and deletions stay hidden for a grace window

Status: Accepted

Date: 2026-11-30

## Context

Users can undo and redo changes to time entries: edits, splits, merges and deletions. Capture keeps running underneath, so by the time someone undoes, a live entry may have kept recording, a new live session may have started, or freed time may have been rebuilt into a new entry. Undo must never overwrite later work, never leave two live sessions, and never revive a segment capture has moved past. Keeping deleted rows around forever just in case would retain data the user asked to remove.

## Decision

History model (`src-tauri/core/src/activity/history.rs`):

- The undo history is the session's and is kept in memory only. Each user change is one `Command` applied inside a savepoint: `Edit` (before/after rows), `Split` and `Merge` (whose inverse depends on time) and `Deletion`.
- Structural removals (a split or merge removing an entry) never soft-delete, since that would blank tracked time; the entry's rows are stashed (`Stash`) for redo.
- `Edit::taken` records what the last undo or redo took from other entries to give its own minutes back, because a freed stretch may have been filled since. The next step gives that back first. Each step is applied to a copy (`stepped`), so a step that fails leaves the command as it was, along with the database.
- When an entry comes back live, `settle_live` joins it to a newer live session capture may have started, or keeps it closed when something sits between them. There are never two live sessions.
- `Merge` remembers the secondary's segments by id, not by time, because overlapping entries interleave. A merge first unlinks activity an earlier edit left linked to either entry from outside the time it now covers, so rebuilding the live merged entry cannot stretch back over it. Unmerging returns activity nobody owned before the merge to nobody, gives the live half what was recorded since the merge, leaves a half the merge closed with nothing recorded into it, and settles any half that is live again with `settle_live`.

Deletions (`src-tauri/core/src/activity/deletions.rs`):

- Deletion is undoable and captures only the fields deletion changes, so restoring a catalog link never overwrites later descriptions.
- A live entry can be deleted: its open segment is given an end, so undo never revives an orphaned open segment, and `forget_deleted_segment` makes the next tick open a fresh segment instead of writing into a missing row.
- Redo of a deletion refuses with a conflict if recording resumed into a restored entry or its activity changed, since undo could not restore that.
- Deleting an entry only hides it for `DELETED_ENTRY_GRACE_MS` (one day). `purge_deleted_entries` then removes it for good with its suggestions, jobs, vectors and events; an undo after that reports a conflict.
- Because no undo history survives a restart, `ActivityStore::from_conn` purges every deleted entry at open.

Frontend:

- The undo/redo shortcut is handled in `src/App.tsx`, not per page, so entry history stays available after navigating away from the page that made it. It ignores key presses while typing, leaving native text undo alone.

## Consequences

- A restart ends the undo window early; that is accepted in exchange for not persisting history.
- Any new entry-changing operation must be recorded as a `Command` and cope with capture having moved on, or undo will conflict or corrupt live state.
## Source

- `src-tauri/core/src/activity.rs` - `DELETED_ENTRY_GRACE_MS`
- `src-tauri/core/src/activity.rs` - `purge_deleted_entries`
- `src-tauri/core/src/activity.rs` - `ActivityStore::from_conn` (purge at open)
- `src-tauri/core/src/activity/deletions.rs` - module docs
- `src-tauri/core/src/activity/deletions.rs` - `capture` (open segment end)
- `src-tauri/core/src/activity/deletions.rs` - `Deletion::apply` (redo check)
- `src-tauri/core/src/activity/deletions.rs` - `forget_deleted_segment`
- `src-tauri/core/src/activity/history.rs` - module docs
- `src-tauri/core/src/activity/history.rs` - `Edit::taken`
- `src-tauri/core/src/activity/history.rs` - `Edit::apply` (returning live entries)
- `src-tauri/core/src/activity/history.rs` - `Merge`
- `src-tauri/core/src/activity/history.rs` - `apply` (`stepped` copy)
- `src-tauri/core/src/activity/history.rs` - `merge_into` (unlinking outside activity)
- `src-tauri/core/src/activity/history.rs` - `unmerge` (`kept` segments)
- `src-tauri/core/src/activity/history.rs` - `unmerge` (live half takes recorded activity)
- `src-tauri/core/src/activity/history.rs` - `unmerge` (`recorded` end)
- `src-tauri/core/src/activity/history.rs` - `unmerge` (`settle_live`)
- `src/App.tsx` - undo/redo `keydown` effect
