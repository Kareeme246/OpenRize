# Approved and invoiced time is frozen by the store itself

Status: Accepted

Date: 2026-11-30

## Context

Approving an entry says its time is final, and an invoice bills a client for specific time. Both the app and the `rize` CLI can change entries, and undo/redo can replay old changes, so a check in one UI would not be enough. Moving invoiced time to another client would change what was already sent.

## Decision

- Approved entries are frozen by the store in `src-tauri/core/src/activity.rs`: every change except unapprove is refused with one message, `LOCKED` ("Approved entries are locked. Unapprove to change them."), so the app and `rize` agree. `src-tauri/core/src/activity/approval_lock.rs` tests this.
- Undo/redo obeys the same rule. In `Edit::apply` (`history.rs`) an approved entry may only leave approval (undoing an Accept); any other change waits for an unapprove. In `Deletion::apply` (`deletions.rs`) catalog links are frozen too: undo or redo cannot change an entry approved since the deletion was recorded.
- `ActivityStore::update_project` refuses to change a project's client when it has invoiced time.
- The frontend mirrors the core: `LOCKED_HINT` in `src/lib/entries.ts` is the same text as `LOCKED`, and views disable their controls for entries where `isLocked` is true.

## Consequences

- Any new entry-changing operation in the store must check approval and return `LOCKED`.
- `LOCKED` and `LOCKED_HINT` must be changed together.
- Disabling a control in the UI is a convenience only; the store's refusal is the guarantee.

## Source

- `src-tauri/core/src/activity.rs` - `update_project` (invoiced client change)
- `src-tauri/core/src/activity/approval_lock.rs` - module docs
- `src-tauri/core/src/activity/deletions.rs` - `Deletion::apply` (approved check)
- `src-tauri/core/src/activity/history.rs` - `Edit::apply` (approved check)
- `src/lib/entries.ts` - `LOCKED_HINT`
- `src/lib/entries.ts` - `isLocked`
