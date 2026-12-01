# Time is local: weeks start Monday, the calendar day turns at 5 AM, DST is respected

Status: Accepted

Date: 2026-11-30

## Context

Time is stored as UTC epoch milliseconds, but people think in local days and weeks. Days are not a fixed length: a DST day is 23 or 25 hours, a wall-clock time can be repeated by a DST change or skipped by one. Late-night work also belongs with the day it started rather than the next one, so the app's calendar day does not start at midnight. The app and the `rize` CLI must agree on what "this week" means.

## Decision

- Everything is local time. Weeks start on Monday, in the app (`startOfWeek` in `src/lib/dates.ts`) and in `rize` (`src-tauri/cli/src/dates.rs`).
- `src/lib/dates.ts` does local-calendar arithmetic with `Date` setters (`addDays`, `startOfDay`), never by adding a fixed 86 400 000 ms, so a DST day is 23 or 25 hours.
- The Calendar's day begins at 5 AM local, including across DST transitions (`calendarDay`, `currentCalendarDay`). The Pulse panel (`src/Pulse.tsx`) loads entries for `currentCalendarDay`; when that day changes, it reloads, so the panel never shows yesterday.
- In `rize`, `local` turns a local wall-clock time into UTC: a time repeated by a DST change resolves to its first occurrence, and one skipped by it does not exist (`None`).
- `EntryFilter` (`src-tauri/core/src/lib.rs`) selects entries that start in `[start_ms, end_ms)`.
- The calendar timeline (`src/pages/calendar/timeline.ts`) has two `Placement`s: `elapsed` (hours elapsed since the day's 5 AM start, so a DST day is 23 or 25 hours) and `wall` (wall-clock hours, used where several columns share one hour gutter).

## Consequences

- Date math that adds fixed millisecond days, or that assumes the day starts at midnight, is wrong on DST days and at night.
- Changing the week start or the 5 AM day boundary means changing the frontend and `rize` together.
- A skipped local time given to `rize` is an error, not silently shifted.

## Source

- `src-tauri/cli/src/dates.rs` - module docs
- `src-tauri/cli/src/dates.rs` - `local`
- `src-tauri/core/src/lib.rs` - `EntryFilter::start_ms` / `end_ms`
- `src/Pulse.tsx` - `day` (`currentCalendarDay`)
- `src/lib/dates.ts` - module docs
- `src/lib/dates.ts` - `calendarDay`
- `src/pages/calendar/timeline.ts` - `Placement`
