# Architecture decision records

Each file records one decision: its context, what was decided and what follows from it. Code
carries no comments (see [0001](0001-no-code-comments.md)); the reasoning behind it lives here.
To add one, take the next number and follow the shape in `.agents/skills/delete-comment/SKILL.md`.

| ADR | Decision |
| --- | --- |
| [0001](0001-no-code-comments.md) | Code carries no comments; decisions live in ADRs |
| [0002](0002-supply-chain-pins.md) | Pin everything CI and release builds consume |
| [0003](0003-release-pipeline.md) | Release workflow compiles without secrets and scopes every token |
| [0004](0004-r2-publish.md) | The R2 publisher trusts only signed installers and never exposes a partial release |
| [0005](0005-install-sh.md) | install.sh is the CLI installer contract and runs only when fully downloaded |
| [0006](0006-windows-installer.md) | Windows installer hooks are best effort and time-bounded; the installer stays unsigned |
| [0007](0007-drive-tooling.md) | Drive and screenshot tooling run isolated instances and act like a user |
| [0008](0008-appearance-prepaint.md) | Appearance is painted before scripts from a hint Rust seeds |
| [0009](0009-skills-lint.md) | The skills lint path rule covers only the verification skills |
| [0010](0010-dependency-choices.md) | Dependency features and versions avoid dead code and duplicate copies |
| [0011](0011-build-script.md) | build.rs stages bundled binaries before tauri-build and copies only on change |
| [0012](0012-bundled-ai-runtime.md) | Bundle a pinned llama-server and embedder whose identity build.rs fixes |
| [0013](0013-data-location-move.md) | Windows data moves from Roaming to Local AppData by a verified, resumable copy |
| [0014](0014-cli-app-discovery.md) | rize launches only its sibling app or an OpenRize-signed one |
| [0015](0015-local-time.md) | Time is local: weeks start Monday, the calendar day turns at 5 AM, DST is respected |
| [0016](0016-cli-confirmation.md) | Destructive rize commands confirm on a terminal and preview with --dry-run |
| [0017](0017-output-sanitizing.md) | Exported and printed text is sanitized and leaves out window detail |
| [0018](0018-local-accounts.md) | Local accounts are data folders, not a security boundary; switching restarts the app |
| [0019](0019-privacy-retention.md) | Private-window detail is erased after classification and never stored or learned from |
| [0020](0020-entry-merge-rules.md) | Neighbouring entries merge only within MERGE_GAP_MS on one local day |
| [0021](0021-undo-history.md) | Undo history lives in memory and deletions stay hidden for a grace window |
| [0022](0022-idle-and-breaks.md) | Presence is input or a display-awake assertion; being away ends the segment at once |
| [0023](0023-catalog-removal.md) | Categories in use are archived and clients with invoices cannot be deleted |
| [0024](0024-approval-freeze.md) | Approved and invoiced time is frozen by the store itself |
| [0025](0025-time-ownership.md) | One owner per minute |
| [0026](0026-live-session-rebuild.md) | Only the live session is rebuilt; closed entries are frozen |
| [0027](0027-ai-learning-feedback.md) | Corrections, splits and edits feed AI learning as verdicts |
| [0028](0028-ai-pipeline.md) | Tiered on-device classification blended by an arbiter with calibrated confidence |
| [0029](0029-ai-providers.md) | One language model at a time behind a Provider, never swapped on the user's behalf |
| [0030](0030-private-window-detection.md) | A window whose privacy cannot be told counts as private |
| [0031](0031-local-ipc.md) | rize reaches the app over a same-user local endpoint with bounded I/O |
| [0032](0032-schema-migrations.md) | Schema migrations rebuild tables when constraints change and keep every total |
| [0033](0033-store-ownership.md) | One process owns the stores and reads use a separate connection |
| [0034](0034-untrusted-paths.md) | Paths from settings, database rows and other apps' windows are untrusted |
| [0035](0035-owner-only-storage.md) | Data and settings are owner-only on disk |
| [0036](0036-cli-protocol.md) | One rize protocol, answered by the same code in the app or in rize |
| [0037](0037-reporting-in-sql.md) | Report totals are computed in SQL over caller-supplied local boundaries |
| [0038](0038-settings-file.md) | Settings are one owner-only JSON file, written atomically and normalized in one place |
| [0039](0039-timers.md) | Stopwatch timers run on the wall clock, start idle and link by tag |
| [0040](0040-tauri-permissions.md) | Every Tauri command is granted per window and checked against the registered list |
| [0041](0041-ai-runtime-isolation.md) | The local model runtime is isolated: loopback, keyed, empty environment, tied to the app |
| [0042](0042-breaks.md) | Break reminders are a pure state machine and input never ends a break |
| [0043](0043-floating-panels.md) | Pulse and the reminder are non-activating floating panels |
| [0044](0044-windows-caption.md) | Windows draws its own caption with a native overlay for Snap Layouts |
| [0045](0045-capture-macos.md) | macOS capture reads titles through Accessibility and asks browsers by bundle id |
| [0046](0046-capture-windows.md) | Windows capture identifies apps by executable and reads URLs through UI Automation |
| [0047](0047-cli-install.md) | The bundled rize is kept on PATH at every launch without replacing anything |
| [0048](0048-onboarding-and-dev-tools.md) | The first-run screen is a marker file and dev tools only simulate |
| [0049](0049-energy-monitor.md) | The energy monitor runs only where the OS reports per-process energy |
| [0050](0050-invoices.md) | Invoices are integer-cent drafts finalized into immutable, numbered PDFs |
| [0051](0051-app-startup.md) | App startup runs in a fixed order before any store opens |
| [0052](0052-login-item.md) | The OS is the source of truth for launch at login |
| [0053](0053-accessibility-permission.md) | Accessibility is judged by a probe and requested only on a button press |
| [0054](0054-tray.md) | The tray icon is a template glyph with a native menu built on open |
| [0055](0055-updater.md) | Updates check on a schedule with bounded timeouts and flush state before restarting |
| [0056](0056-accessible-ui.md) | UI identity is never colour alone and controls are native elements |
| [0057](0057-frontend-state-from-rust.md) | Rust owns state; the frontend replaces it from full answers |
| [0058](0058-tauri-events.md) | Tauri events are subscribed through useTauriEvent |
| [0059](0059-webview-quirks.md) | Layout and CSS work around known WebKit and Chromium quirks |
| [0060](0060-design-tokens.md) | Colours come from semantic tokens and a name-hashed palette |
| [0061](0061-shared-colour-swatches.md) | Project and category colours are one shared swatch set |
| [0062](0062-ai-chat-commands.md) | The AI chat proposes rize commands from copied words and Rust decides every value |
| [0063](0063-release-notes.md) | Release notes are a committed file per version and the generated body is the fallback |
| [0064](0064-lint-ratchets.md) | Suppressions, raw design values and file size are held by count ratchets |
| [0065](0065-no-panics-outside-tests.md) | Rust code outside tests does not unwrap or expect |
| [0066](0066-typescript-strictness.md) | TypeScript runs with the strict index and optional-property checks |
| [0067](0067-knip-dead-code.md) | knip is the dead-code gate |
