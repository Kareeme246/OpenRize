# Categories in use are archived and clients with invoices cannot be deleted

Status: Accepted

Date: 2026-11-30

## Context

Time entries point at categories, and projects point at clients. Approved entries are frozen and reports group by category, so a category that entries still use cannot simply disappear. Invoices bill a client, so deleting a client with invoices would orphan what was already billed.

## Decision

- `ActivityStore::remove_category` archives a category if any non-deleted time entry uses it (`category_is_used`); otherwise it deletes it through the undoable delete path (`delete_category`).
- `ActivityStore::delete_client` soft-deletes a client and detaches its projects, but is refused when the client has invoices (`ensure_client_deletable`); the message tells the user to archive it instead.
- `preview_category_removal` and `preview_delete_client` apply the same rules, so the UI and `rize` dry runs show the same outcome.

## Consequences

- "Remove" on a used category is never a hard delete; archived categories must keep rendering in old entries and reports.
- Clients that have been invoiced can only be archived.

## Source

- `src-tauri/core/src/activity.rs` - `remove_category`
- `src-tauri/core/src/activity.rs` - `delete_client`
