# rize command reference

Every command `rize` has or is planned to have, the app command it maps to, and whether it
works while the app is closed. Keep this file current: a PR that adds, changes or removes a
command, or changes the app command behind one, updates its row here.

## How rize reaches the data

- **App running:** rize sends the request to the app's local endpoint (a Unix socket on macOS,
  a named pipe on Windows). The app stays the only writer while it runs, and open windows and the
  tray update at once.
- **App closed, or not installed at all:** rize opens the stored data itself and answers with
  the same code the app uses (`openrize_core::rpc`). Everything that reads or edits stored data
  works; nothing new is tracked until the app runs again, and it picks the edits up at launch. A
  lock file keeps the app and rize from ever holding the stores at once.
- **rize never creates the data.** Only the app makes and migrates the database. Without one,
  rize exits with "This laptop doesn't have any rize data. Are you sure you've installed the app
  before?"; with one from another app version, it fails with `INCOMPATIBLE` and leaves it alone.

There are two ways to get rize: it comes bundled with the app (the app links it into
`~/.local/bin` on macOS, or puts its folder on the user PATH on Windows, at every launch;
`rize install-path` does the same by hand), or the curl installer (`install.sh`) installs it on
its own. Only an installed app does this (not a dev build, nor on macOS one run from a disk
image), and on macOS it never replaces a file, or a link that does not point into an OpenRize
app. A standalone rize finds the
installed app only to launch it (`rize app start`, `rize app open`, `rize track start`). On macOS
it launches an app it found this way only if OpenRize's Developer ID signed it; the app next to
rize and the one `RIZE_APP` names are launched as they are.

Human output shows text from the data (names, descriptions, window titles) with every control
character replaced, so nothing stored can send escape sequences to the terminal. `--json` is
exact.

`rize app start` only launches the app (in the background, no window). Tracking is its own
command: `rize track start`, or `rize app start --track` to do both.

Without `--data-dir`, rize reaches the folder the app has open: the account it remembers, or the
data directory itself for No account (`openrize_core::accounts::resolve`). Switching accounts is
not a CLI command.

## Status

- **Shipped:** in the current binary.
- **M2:** next.
- **Later:** planned, not scheduled.

## Commands

In the "App closed" column, "Yes" means the command works with the app closed or not installed
at all, as long as the app has run once on this machine. "Needs app" means the command depends on
live app state, so rize says the app is not running and suggests `rize app start`. "Starts app"
means the command launches the app itself, because that is what it asks for, so it needs the app
installed.

| Command | What it does | App command | App closed | Status |
| --- | --- | --- | --- | --- |
| `rize` / `rize status [--full]` | Whether the app is running, tracking state, current activity, today's totals, entries to review and running timers (break state in `--json`). Titles and URLs only with `--full`. | `activity_snapshot`, `list_timers`, `break_state` | Stored totals and timers; no live activity | Shipped |
| `rize app start [--track] [--show]` | Launch the app in the background (menu bar only, no window or Dock icon). `--track` also turns tracking on; `--show` opens the window. Waits until the app answers. | launches the app with `--background` | Starts app | Shipped |
| `rize app status` | Running or not, app version and data directory. | `Hello` handshake | Yes | Shipped |
| `rize app open [--review]` | Show the window, on today's review queue with `--review`. | `open_main_window` | Starts app | Shipped |
| `rize app quit` | Close the open segment and exit, as the tray's Quit does. Returns once the app has released the data. | `AppHandle::exit` | Nothing to do | Shipped |
| `rize track start` | Turn tracking on, launching the app if needed. | `set_capture_enabled` | Starts app | Shipped |
| `rize track stop` | Turn tracking off. | `set_capture_enabled` | Yes (saved for next launch) | Shipped |
| `rize track idle <minutes>` | Set the idle threshold. | `set_idle_threshold` | Yes | Shipped |
| `rize focus start [label]` / `rize focus stop` | Start or end a manual focus session. | `start_session`, `stop_session` | Needs app | Shipped |
| `rize timers list` | All timers with elapsed time and state. | `list_timers` | Yes | Shipped |
| `rize timers new <label>` | Create a timer. | `create_timer` | Yes | Shipped |
| `rize timers start` / `pause` / `reset` / `rm <timer>` | Control or delete a timer by id or label; reset and rm are confirmed. Start and pause on a tagged timer start or pause every timer with that tag; reset and rm act on that timer alone. `--dry-run` on start and pause lists each timer it would change and any already in that state. | `start_timer`, `pause_timer`, `reset_timer`, `delete_timer` | Yes | Shipped |
| Timer reordering (CLI not yet exposed) | Persist the complete timer order or move one timer up/down within its section; available in the Stopwatches UI. | `reorder_timers`, `move_timer` | Not yet exposed by CLI | Planned |
| `rize timers rename <timer> <label>` | Rename a timer. | `rename_timer` | Yes | Shipped |
| `rize timers segments list <timer>` | The segments that make up a timer's total: id, start, end and length. `--json` is the timer, with `segments[]` of `id`, `startedAt`, `endedAt` and the derived `durationMs`. | `list_timers` | Yes | Shipped |
| `rize timers segments add <timer> --from <start> (--to <end> \| --for <length>)` | Add a segment as a start and an end, as a time entry is. `--for 90m` is a shortcut that derives the end as the start plus the length; it cannot be combined with `--to`. A segment may be zero length; an end before the start is refused with `INVALID_ARGUMENT`. | `add_timer_segment` | Yes | Shipped |
| `rize timers segments edit <timer> <segment> [--from <start>] [--to <end>]` | Change a segment's start, its end or both; the one left out stays. The result must still end at or after its start. Segment ids come from `segments list`. | `update_timer_segment` | Yes | Shipped |
| `rize timers segments rm <timer> <segment>` | Remove one segment from a timer's total. | `delete_timer_segment` | Yes | Planned |
| `rize timers tag list` | Every tag with its timers, how many are running and the combined time. `--json` is the timers, each with its `tag` (or null). | `list_timers` | Yes | Shipped |
| `rize timers tag add <timer> <tag>` | Tag a timer, linking it to every timer with that tag: starting or pausing one starts or pauses them all. A name matching an existing tag in any case takes its spelling. | `set_timer_tag` | Yes | Shipped |
| `rize timers tag rm <timer>` | Remove a timer's tag, unlinking it. | `set_timer_tag` | Yes | Shipped |
| `rize timers tag start <tag>` / `pause <tag>` | Start every paused timer with the tag, or pause every running one (a tag is matched by name or a unique prefix). | `start_timer_tag`, `pause_timer_tag` | Yes | Shipped |
| `rize timers section list` | Every section in page order with the timers under it. `--json` is `{ sections, timers }`: each section's `id`, `name`, `ordinal` and `createdAt`, and the timers, each with its `sectionId` (or null). | `list_timer_sections`, `list_timers` | Yes | Shipped |
| `rize timers section new <name>` | Add an empty section after the others; a name another section has (any case) is refused with `INVALID_ARGUMENT`. Answers as `section list` does. | `create_timer_section` | Yes | Shipped |
| `rize timers section rename <section> <name>` | Rename a section, by id, name or a unique prefix. | `rename_timer_section` | Yes | Shipped |
| `rize timers section rm <section>` | Delete a section. Its timers stay, with their time, in no section; nothing is deleted, so it is not confirmed. | `delete_timer_section` | Yes | Shipped |
| `rize timers section move <timer> [<section>]` | Move a timer to the end of a section, or out of any section when none is named. Sections only arrange timers; they never start, pause or total them. | `move_timer_to_section` | Yes | Shipped |
| Section reordering (CLI not yet exposed) | Persist the order of sections; available in the Stopwatches UI. | `reorder_timer_sections` | Not yet exposed by CLI | Planned |
| `rize timers saves <timer>` / `saves add` | List a timer's saved states (label, elapsed time and when each was saved), or record one now. | `list_timer_saved_states`, `save_timer_state` | Yes | Planned |
| `rize entries list` | Filter by range, project, client, category, app, status, billable and search. Newest first, `--limit` 1 to 5000. | `query_time_entries` | Yes | Shipped |
| `rize entries show <id>` | One entry with its apps, events and AI suggestion; window titles with `--full`. `--json` also carries `detail.merge`: the neighbour on each side it could merge with, the gap each would claim, and the tolerance. | `get_entry_detail` | Yes | Shipped |
| `rize entries add --from --to [fields] [--pending]` | Create a manual entry, approved unless `--pending` keeps it in the review queue (the AI page's entries are made this way). It keeps the minutes it covers: pending or live entries it overlaps are trimmed, split around it or removed, and the live session closes before it. Refused when its time range overlaps approved entries: unapprove those entries first. `--dry-run` runs the create and rolls it back, listing the minutes it would take from each entry (`taken`) or the refusal. | `create_time_entry` | Yes | Shipped |
| `rize entries edit <id...> [fields]` | Change description, project, category, billable, start or end on one or many entries; `none` clears a project or category. Moving a start or end takes the gained minutes from the pending or live entries there, as `add` does, and is refused when it would reach into approved entries. Times change on one entry at a time. Refused on approved entries (the whole batch): unapprove first. | `update_time_entry`, `update_time_entries` | Yes | Shipped |
| `rize entries approve <id...>` / `--all-pending [range]` | Approve entries, or every pending entry in a range. | `approve_time_entries` | Yes | Shipped |
| `rize entries unapprove <id...>` | Send entries back to review. | `unapprove_time_entries` | Yes | Shipped |
| `rize entries reject <id>` | Reject an AI suggestion. | `reject_time_entry` | Yes | Shipped |
| `rize entries split <id> --at <time>` | Split one entry in two. Refused on an approved entry. | `split_time_entry` | Yes | Shipped |
| `rize entries merge <id> <other-id>` | Merge two neighbouring entries on the same day into one: they must overlap, touch or sit no more than five minutes apart; the merged entry spans the earliest start to the latest end, so a gap becomes tracked time (taken from any pending entry in it; refused when an approved entry is) and an overlap is absorbed. Refused when either is approved. | `merge_time_entries` | Yes | Shipped |
| `rize entries rm <id...>` | Delete entries (confirmed). Refused when any is approved. The app can undo it for a day; after that, or once the app or `rize` next opens the data itself, the entry and everything derived from it are removed for good. | `delete_time_entries` | Yes | Shipped |
| `rize entries rebuild [range]` | Rebuild entries from recorded activity (confirmed). | `rebuild_time_entries` | Yes | Shipped |
| `rize entries export --format csv\|json [--out file]` | Export filtered entries to stdout or a file. | `export_time_entries` (`reports::export_body`) | Yes | Shipped |
| `rize review [range]` | Pending entries, today by default. | `query_time_entries` (pending) | Yes | Shipped |
| `rize report --by project\|client\|category\|app\|status\|none --per day\|week\|month\|total` | Totals for a range, with the filters of `entries list`. | `entry_rollup` | Yes | Shipped |
| `rize projects list` / `show <project>` | Projects; one with this month's time, budget and rules. | `list_projects`, `project_stats`, `project_rules` | Yes | Shipped |
| `rize projects add` / `edit` / `rm` | Manage projects; rm is confirmed and refused when it would change approved entries. | `create_project`, `update_project`, `delete_project` | Yes | Shipped |
| `rize clients list` / `show` / `add` / `edit` / `rm` | Manage clients; show lists their projects; rm is confirmed. | `list_clients`, `create_client`, `update_client`, `delete_client` | Yes | Shipped |
| `rize categories list` / `add` / `edit` / `rm` | Manage categories; rm is confirmed and archives a category that has entries or deletes an unused one. | `list_categories`, `create_category`, `update_category`, `delete_category`, `remove_category` | Yes | Shipped |
| Category reordering (CLI not yet exposed) | Persist the complete category order; available on the Categories page. | `reorder_categories` | Not yet exposed by CLI | Planned |
| `rize settings list` / `get <key>` / `set <key> <value>` | Every preference by dotted key, such as `tracking-hours.monday.start` or `breaks.enabled`. Writes one field at a time. `ai-llm` (`apple`, `local` or `none`) picks the language model and `local-model` names a GGUF file in the models folder (`null` clears it); the running app switches on its next job. A model file is read by a native parser, so only use one from a source you trust. | `get_settings`, `SettingsStore::patch` | Yes (applies on next launch) | Shipped |
| `rize paths` | The open account, the settings file, the data directory and the database path. | `storage_paths` | Yes | Shipped |
| `rize account` / `rize account list` | The account the app opens (or No account) and every account. Switching accounts stays in the app. | `accounts_state` | Yes | Planned |
| `rize install-path` | Put `rize` on PATH: a symlink on macOS, the user PATH on Windows. | client only | Yes | Shipped |
| `rize uninstall-path` | Remove the installed command from `~/.local/bin` on macOS, or its folder from the user PATH on Windows, even if the app is gone. | client only | Yes | Shipped |
| `rize completions bash\|zsh\|fish\|powershell\|elvish` | Print a shell completion script. | client only | Yes | Shipped |
| `rize projects discover` / `dismiss <key>` | Suggested projects from recent activity. | `discover_projects`, `dismiss_project_suggestion` | Yes | M2 |
| `rize projects import <file.csv>` | Bulk import projects. | `import_projects_csv` | Yes | M2 |
| `rize projects hints <project> --preview` | Preview which activity a hint list would match. | `preview_project_hints` | Yes | M2 |
| `rize apps list` / `edit <app>` | Default category or project per app; exclude or include an app. | `list_apps`, `update_app` | Yes | M2 |
| `rize invoices list` / `show <invoice>` | Invoices with status and totals. | `list_invoices`, `get_invoice` | Yes | M2 |
| `rize invoices billable --client --from --to` | Uninvoiced billable time for a client. | `list_billable_entries` | Yes | M2 |
| `rize invoices draft` / `quote` | Create or update a draft; `quote` prints totals without saving. | `save_invoice_draft`, `quote_invoice` | Yes | M2 |
| `rize invoices finalize` / `paid` / `unpaid` / `void` / `rm` | Invoice lifecycle; finalize and void are confirmed. | `finalize_invoice`, `set_invoice_paid`, `void_invoice`, `delete_draft_invoice` | Yes | M2 |
| `rize invoices pdf <invoice> --out file` | Write the PDF, the same bytes the app renders. | `get_invoice_pdf` | Yes | M2 |
| `rize invoices profile show` / `edit`, `logo set <file>` / `clear` | Sender profile and logo. | `get_invoice_profile`, `update_invoice_profile`, `set_invoice_logo`, `clear_invoice_logo` | Yes | M2 |
| `rize breaks status` / `start` / `end` / `snooze <min>` / `skip` / `extend` / `pause [--until]` | Control break reminders. | `break_state`, `start_break`, `end_break`, `snooze_break`, `skip_break`, `extend_break`, `pause_break_reminders` | Needs app | M2 |
| `rize breaks list --from --to` | Past breaks. | `list_breaks` | Yes | M2 |
| `rize ai status` / `rules` / `rules accept` / `reject <rule>` | Classifier state, queue and suggested rules. | `ai_status`, `resolve_rule_suggestion` | Needs app | M2 |
| `rize ai metrics [--days]` | Classification accuracy. | `ai_metrics` | Yes | M2 |
| `rize ai retrain` / `reset-learned --days` / `retry <entry>` | Retrain, forget recent corrections, or reclassify one entry (confirmed where destructive). | `ai_retrain`, `ai_reset_learned`, `retry_classification` | Needs app | M2 |
| `rize energy summary [--days]` / `history` / `reset` | Battery and energy history. | `get_energy_summary`, `query_energy_history`, `reset_energy_history` | Yes | M2 |
| `rize login-item status` / `enable` / `disable` | Launch at login. | `launch_at_login`, `set_launch_at_login` | Needs app on macOS | M2 |
| `rize update status` / `check` / `install` | App updates. | `update_status`, `check_for_updates`, `install_update` | Needs app | M2 |
| `rize activity --from --to [--full]` | Raw activity segments; titles only with `--full`. | `activity_snapshot` | Yes | Later |
| `rize status --watch` | Live status that redraws on every change. | new streaming subscription | Needs app | Later |
| `rize ai classify` / `models` | Classification and model downloads for a non-Apple model backend. | new | Later | Later |

## Left to the window

These app commands only serve what is on screen, so rize leaves them out:
`resize_pulse_panel`, `hide_pulse_panel`, `resize_reminder_panel`, `expand_break_reminder`,
`open_break_settings`, `open_data_dir`, `render_invoice_preview`, `installed_release_notes`, `get_invoice_logo`, `preview_break_chime`,
`dismiss_stopwatch_reminder`, `mark_segment_reviewed` and the debug-only `dev_sample_break_reminder`. Appearance preferences
stay reachable through `rize settings set`.

## Conventions

| Area | Rule |
| --- | --- |
| Output | Plain aligned tables, no color. Durations as `3h 25m`, times local. |
| `--json` | One envelope for every command, errors included: `schemaVersion`, `ok`, `data`, `error { code, message }`. Adding a field is compatible; removing or renaming one bumps `schemaVersion` (now 4: a timer's `group` became `tag`). The app and `rize` must also agree on the protocol version (now 4: groups became tags that link start and pause, and timers gained sections), or `rize` stops with exit 4. |
| Exit codes | 0 success, 1 operation failed, 2 invalid arguments (including an unconfirmed deletion), 3 app needed but not running, 4 incompatible versions (the running app speaks another rize protocol, or the stored data is from another app version). |
| Error codes | `INVALID_ARGUMENT`, `NOT_FOUND`, `AMBIGUOUS` (with `candidates`), `NO_DATA`, `APP_NOT_RUNNING`, `INCOMPATIBLE`, `FAILED`. `NO_DATA` means the app never ran on this machine. |
| Dates | A bare date covers the whole local day (`--to 2026-09-30` includes that day); offset-less times are local. `today`, `yesterday`, weekday names, `this-week`, `last-week`, `this-month` and `last-month` work for `--from`, `--to` and `--period`; `--last 7d` (or `90m`, `12h`, `2w`) runs up to now. Weeks start on Monday. Ranges default to today. |
| Names | Projects, clients, categories and timers take an id, an exact name or a unique case-insensitive prefix; two matches fail with `AMBIGUOUS` and list both. Entries take a full id or its last characters (lists show the last eight). |
| Confirmation | Deleting, voiding, finalizing, resetting and rebuilding prompt on a terminal and need `--yes` otherwise. `--dry-run` skips the prompt (see Dry run). |
| Dry run | `--dry-run` takes `timers reset`, `timers rm`, `timers start`, `timers pause`, `entries add`, `entries rm`, `entries rebuild`, `projects rm`, `clients rm` and `categories rm`. It resolves references exactly as the real command does (so `NOT_FOUND` and `AMBIGUOUS` come back the same) and, for deletions and `entries add`, runs the same store code and rolls it back. It prints what would change and changes nothing; it needs no `--yes` and never prompts. `--json` returns the preview as `data` with `dryRun: true`, `operation` and `refused`. When the real command would be refused, the preview still succeeds (exit 0) and `refused` carries `{ code, message }` with the real message; otherwise `refused` is `null`. Any other command rejects `--dry-run` with `INVALID_ARGUMENT` (exit 2) before it reaches the app or the data. |
| Paging | `entries list` takes `--limit` (default 50) and reports `truncated` when more match. |
| Privacy | Window titles and URLs only with `--full`. |
| Global flags | `--json`, `--full`, `--yes` (`-y`), `--dry-run`, `--data-dir` (another app data directory, such as a dev build's). `RIZE_APP` points rize at a specific app binary to launch, for dev builds. |
