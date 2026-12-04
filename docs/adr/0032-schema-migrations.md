# Schema migrations rebuild tables when constraints change and keep every total

Status: Accepted

Date: 2026-11-30

## Context

The schema has evolved through numbered versions (`SCHEMA_VERSION`, tracked in `PRAGMA user_version`), and several steps had to change data that users already rely on:

- SQLite cannot alter a CHECK constraint or a primary key in place, yet the move to real invoice documents needed new constraints on `invoices` and `invoice_lines`.
- Removing the `source = 'agent'` time could not use a soft delete: the entry builder counts soft-deleted rows as covering their span.
- Draft invoices may already bill time that a migration removes or reshapes; issued invoices are frozen documents.
- Timers gained grouping, and later the group became a tag and timers gained sections.

## Decision

`run_migrations` in `src-tauri/core/src/migrations.rs` applies each version step in its own transaction and stamps `user_version` at the end of that step.

- When a constraint or key changes, the table is rebuilt: rename the old table, create the new one, copy rows across, drop the old one (`INVOICE_DOCUMENTS_V5` does this for `invoices` and `invoice_lines`, and also adds `invoice_profile` and `invoice_sequences`).
- v5 converts existing invoices: USD drafts become editable drafts with Net 30 terms, every other invoice is marked `legacy`, `sent` becomes `open`, and rates become integer cents.
- v6 (`INVOICE_FROM_V6`) drops the `legacy` concept: legacy invoices and their lines are deleted and the time they reserved is released first (`invoice_id` set to NULL), so no `invoice_id` dangles. Every invoice gets its own From columns, backfilled from a finalized invoice's `issuer_json` snapshot, or from the current `invoice_profile` for drafts.
- v10 (`REMOVE_AGENTS_V10`) deletes `source = 'agent'` time outright, with its dependent rows and job tables. Draft invoice lines that billed that time become `manual` lines with the same amounts; issued invoices are untouched.
- v13 adds a timer group as a plain `group_name` column: a group is just the timers sharing the name, so there is no groups table.
- v15 renames that column to `tag` (the same name on each timer) and adds `timer_sections` with `section_id` on timers. Section timers keep the one global `ordinal`, so each section reads in that order.
- v17 drops `timers.accumulated_ms`, retired since v12. A timer's total is the sum of its `timer_segments` (`TIMER_SELECT` in `timers.rs`). The v11 step is the only one that reads the column, to carry an old total into `timer_segments`; it runs before v17, so old databases still upgrade, and a fresh database gets the column from `TIMERS_V11` and loses it again at v17.

## Consequences

- A migration that changes a constraint or key must rebuild the table; there is no in-place shortcut in SQLite.
- Migrations must not change what an issued invoice says, and must keep a draft's line amounts when they reshape the time behind them.
- Removing time from the database means a hard delete, or the entry builder will treat the span as still covered.
- Timer grouping is a column (`tag`), not a table; linked timers are found by the shared name.
- A step that reads a column a later step drops keeps working only while it runs first: the v11 step must stay before v17. A test fixture that rebuilds a schema older than v17 adds `accumulated_ms` back.

## Source

- `src-tauri/core/src/migrations.rs` - `run_migrations` (v13 step)
- `src-tauri/core/src/migrations.rs` - `run_migrations` (v15 step)
- `src-tauri/core/src/migrations.rs` - `REMOVE_AGENTS_V10`
- `src-tauri/core/src/migrations.rs` - `INVOICE_DOCUMENTS_V5`
- `src-tauri/core/src/migrations.rs` - `INVOICE_FROM_V6`
- `src-tauri/core/src/migrations.rs` - `run_migrations` (v17 step)
