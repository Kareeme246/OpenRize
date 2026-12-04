# Neighbouring entries merge only within MERGE_GAP_MS on one local day

Status: Accepted

Date: 2026-11-30

## Context

Merging two time entries turns the time between them into tracked time. Merging entries far apart, or on different days, would invent work that never happened and blur day totals. Overlapping entries are a special case: they have no gap at all. A span that ends exactly at midnight is the previous day's work, not a span that crosses into the next day.

## Decision

- `merge_gap` in `src-tauri/core/src/activity.rs` defines a neighbour and returns the untracked time between two entries, or `None`:
  - overlapping entries are neighbours with a gap of 0, as long as the whole span is on one local day;
  - otherwise the gap must be at most `MERGE_GAP_MS` (five minutes) and both of its ends on the same local day (`same_local_day`).
- For overlapping entries, the span's last instant is taken as one millisecond before its end, so a span that stops exactly at midnight still belongs to the day before.
- The merge in `src-tauri/core/src/activity/history.rs` refuses anything `merge_gap` rejects. The merged entry spans both entries, so exactly that gap becomes tracked time and an overlap is absorbed.
- `ActivityStore::merge_candidates` applies `merge_gap` to the stored entries around one entry and picks the closest neighbour on each side (earlier or later by start, then end, then id). `get_entry_detail` sends them as `EntryDetail.merge` with their gaps and `MERGE_GAP_MS`, and the review panel offers only those, so it never offers a merge the store would refuse. A recording entry is measured by its stored end, as the merge measures it.

## Consequences

- The UI and `rize` cannot merge arbitrary entries; the refusal message names the rule (overlap, touch, or at most five minutes apart, on the same day).
- Changing `MERGE_GAP_MS` changes how much untracked time a merge can claim.
- Any other code that decides adjacency for merges should reuse `merge_gap` rather than restate the rule; the frontend holds no copy of it and reads `EntryDetail.merge`.

## Source

- `src-tauri/core/src/activity.rs` - `merge_gap`
- `src-tauri/core/src/activity.rs` - `merge_gap` (overlap span's last instant)
- `src-tauri/core/src/activity/history.rs` - `merge_into` (`merge_gap` check)
- `src-tauri/core/src/activity.rs` - `merge_candidates`
