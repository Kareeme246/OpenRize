# Exported and printed text is sanitized and leaves out window detail

Status: Accepted

Date: 2026-11-30

## Context

Stored text (window titles, names, descriptions) comes from other apps and from users. It can carry terminal escape sequences, and a CSV cell that starts with `=` runs as a formula when the file opens in a spreadsheet. Exports also leave the machine, and window titles and URLs are the private part of what is captured.

## Decision

- `plain` in `src-tauri/cli/src/render.rs` sanitizes all text `rize` prints: newlines and tabs become spaces, and every other control character (C0, DEL, C1) becomes a visible replacement mark. JSON output is sanitized the same way, keys included.
- `ExportRow` in `src-tauri/core/src/reports.rs` has no window title or URL field; exports carry date, times, hours, description, category, project, client, status and billable only.
- `csv_field` prefixes a value that starts with `=`, `+`, `-`, `@`, tab or carriage return with `'`, and quotes fields that need it.

## Consequences

- Any new `rize` output path must go through `plain` (or the JSON sanitizer).
- Adding titles or URLs to exports would leak the private part of the capture; it needs a decision of its own.
- Exported CSV descriptions that start with a formula character show a leading `'`.

## Source

- `src-tauri/cli/src/render.rs` - `plain`
- `src-tauri/core/src/reports.rs` - `ExportRow`
- `src-tauri/core/src/reports.rs` - `csv_field`
