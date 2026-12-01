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
- `timers.accumulated_ms` is retired since v12. A timer's total is the sum of its `timer_segments` (`TIMER_SELECT` in `timers.rs`), and only the v11 step still reads the column, to carry an old total into `timer_segments`. The column is `NOT NULL` with no default, so `TimerStore::create_at` writes `0` into it for every new timer. It is still written, not dropped, only because no migration has dropped it yet (https://github.com/Kareeme246/OpenRize/issues/184).

## Consequences

- A migration that changes a constraint or key must rebuild the table; there is no in-place shortcut in SQLite.
- Migrations must not change what an issued invoice says, and must keep a draft's line amounts when they reshape the time behind them.
- Removing time from the database means a hard delete, or the entry builder will treat the span as still covered.
- Timer grouping is a column (`tag`), not a table; linked timers are found by the shared name.
- Dropping `accumulated_ms` takes a new migration step (`ALTER TABLE timers DROP COLUMN`, as v15 does for `group_name`) in the same change that removes it from the `INSERT` in `TimerStore::create_at` and from the test fixtures. Removing only the `0` from the insert fails the `NOT NULL` constraint on every new timer; dropping only the column fails every insert with "no such column". Old databases still upgrade, because the v11 step that reads the column runs before any later step.

## Source

- `src-tauri/core/src/migrations.rs` - `run_migrations` (v13 step)
- `src-tauri/core/src/migrations.rs` - `run_migrations` (v15 step)
- `src-tauri/core/src/migrations.rs` - `REMOVE_AGENTS_V10`
- `src-tauri/core/src/migrations.rs` - `INVOICE_DOCUMENTS_V5`
- `src-tauri/core/src/migrations.rs` - `INVOICE_FROM_V6`
- `src-tauri/core/src/timers.rs` - `TimerStore::create_at` (`accumulated_ms`)
