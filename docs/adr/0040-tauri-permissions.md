# Every Tauri command is granted per window and checked against the registered list

Status: Accepted

Date: 2026-11-30

## Context

Tauri only checks app commands against capabilities once the app has at least one permission file. Without that, every window, including the small Pulse and reminder panels, can call every registered command. With it, a command missing from a permission is rejected at runtime in that window. A command listed in a permission but not registered is a typo.

## Decision

- `src-tauri/permissions/` holds one permission per window (`main.toml` as `main-window`, `pulse.toml` as `pulse-panel`, `reminder.toml` as `reminder-panel`), each listing the commands that window calls. The capabilities in `src-tauri/capabilities/` grant each permission to its window only.
- Commands that are registered but that nothing in the frontend calls are listed in `UNGRANTED` in the `acl_tests` module of `src-tauri/src/lib.rs`, and no window is granted them.
- The test `every_registered_command_is_granted_or_listed_as_ungranted` reads `generate_handler!` and the generated ACL manifests and fails unless every registered command is either granted or in `UNGRANTED`, and every listed command is registered. It also fails if an `UNGRANTED` command is granted to a window.

## Consequences

- Adding a Tauri command means adding it to the permission of each window that calls it (or to `UNGRANTED`), in the same change.
- Deleting every file in `src-tauri/permissions/` would silently turn off command checking altogether.
- A window can only call what its permission lists.

## Source

- `src-tauri/permissions/main.toml` - `main-window` permission
- `src-tauri/src/lib.rs` - `acl_tests::UNGRANTED`
- `src-tauri/src/lib.rs` - `acl_tests::every_registered_command_is_granted_or_listed_as_ungranted`
