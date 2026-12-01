# Report totals are computed in SQL over caller-supplied local boundaries

Status: Accepted

Date: 2026-11-30

## Context

My Timesheet, Time Entries, Calendar Month and Projects show filtered entries and totals over ranges as long as a year. Sending every entry across IPC to total it in the frontend would be slow. Buckets are local days, weeks or months, and a day that crosses a DST change is 23 or 25 hours long; Rust would otherwise have to guess the user's time zone to cut them.

## Decision

- `src-tauri/core/src/reports.rs` holds the filtered entry queries and the SQL aggregations behind those views. Totals are computed in SQL, so only the totals cross IPC.
- Callers pass bucket boundaries as epoch ms. The backend checks them (2 to `MAX_BUCKETS + 1` boundaries, strictly ascending) and aggregates between them without computing any calendar itself, so DST days come out 23 or 25 hours.

## Consequences

- New report views add a SQL aggregation in `reports.rs` rather than totalling entries in TypeScript.
- The caller owns calendar logic: whoever builds the boundaries decides what a day, week or month is in local time.
- `MAX_BUCKETS` caps how many buckets one query may ask for.

## Source

- `src-tauri/core/src/reports.rs` - module docs
