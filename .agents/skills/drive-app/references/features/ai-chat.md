---
id: ai-chat
title: AI page
summary: Type what you did in plain words to log a session, or start or pause one of your stopwatches; the on-device model proposes a rize command, Rust decides every value from the typed words, and a card in the thread is confirmed before anything changes.
surfaces: [window]
routes: [ai]
code: [src/pages/Ai.tsx, src/pages/ai, src/hooks/useChatThread.ts, src/lib/chat.ts, src/components/Spinner.tsx, src-tauri/src/chat.rs, src-tauri/core/src/ai/chat.rs, src-tauri/core/src/ai/chat]
rize: ["rize entries add", "rize entries list", "rize timers start", "rize timers pause", "rize timers list", "rize settings get", "rize settings set"]
reach-macos: partial
reach-windows: partial
reach-rize: partial
verified: 2026-12-08 macos-drive
---

# AI page

The AI page is a chat: a thread above and a composer as the centre of the page. A message is read by the language model on this device (Apple's model through the sidecar, or a local GGUF), which answers with one `rize` command and words copied from the message, in a short loop that sends any word-check error back to it. Rust then resolves projects and stopwatches with `rize`'s own name rules, reads times with a fixed table, dry-runs the real operation and shows a card in the thread. Nothing changes until the card is confirmed. v1 does two things: log a session (`rize entries add --pending`) and start or pause an existing stopwatch (`rize timers start` or `pause`). Everything else gets a reply in the thread. The thread lives only in memory for the session; typed sentences are never stored. Decisions are in `docs/adr/0062-ai-chat-commands.md`.

## Sub-features

- composer: the "Message" text area (Enter sends, Shift+Enter adds a line, IME composition is respected) and the "Send" button, which shows a spinner while a message is read; the line "Runs on this Mac. One action per message. You confirm every change." sits under it.
- reading: "Reading your message…" with a spinner while the model answers.
- card-log: a "Log time" card with Project, When, Category and Note rows, each with the words it came from ("from “Cupboard”", "placed: first free 40 min in the afternoon (12:00 – 17:00)", "most of your Cupboard time", "default: you did not describe the work"), the dry run line ("Takes no time from other entries", "Takes 25m from …" or the store's refusal), "Saved as pending, in your review queue", the equivalent `rize entries add ... --pending` line, and the "Edit in Add time" and "Log" buttons.
- card-timer: a "Start stopwatch" or "Pause stopwatch" card with the Stopwatch row, the dry run ("Starts Headspan", "… is already running, so nothing would change") and the `rize timers start NAME` line, and a "Start" or "Pause" button.
- needs-you: a value that cannot be traced to typed words is shown as an input with "Needs you · …" in amber ("“arvo” is not a time I know: choose a time", "No project called “cupbord”. Did you mean Cupboard?", "Choose a category", "Describe the work"); offered readings appear as chips. The apply button stays disabled until every field is set.
- edit: "Edit every field" (the pencil) turns every row into an input; a changed field reads "set by you" and the card is checked again in Rust ("Checking…" with a spinner).
- dismiss: "Dismiss" (the X) or Escape turns the card into "Dismissed. Nothing was changed."
- add-time: "Edit in Add time" opens the Add time sheet prefilled from the card; adding the entry there turns the card into "Handed to Add time."
- receipt: after applying, "✓ Logged 40 min on Cupboard, Mon 7 Dec 12:00 – 12:40, pending · Undo · Show entry", "✓ Started Headspan · Undo" or "✓ Paused Reading · Undo". Undo deletes the logged entry, or puts the stopwatch back as it was (a start is discarded, a pause reopens the run), and reads "Undone: …".
- replies: a question gets "I can't answer questions about your time yet. Your totals are in Timesheets." with "Open Timesheets →"; a change to logged time points to "Open Time Entries →"; several actions get "I do one thing per message, so I did none of them. Send them one at a time."
- no-model: when the language model is unavailable the composer is disabled and a notice gives the reason ("No language model is selected.", "Apple Intelligence is off." …) with an "Add time" button.
- open-on-ai: Settings > General > "Open OpenRize on the AI page" (off by default) makes the window open on this page.

## How to get to it

- Sidebar: AI > AI, the first item.
- At launch, when "Open OpenRize on the AI page" is on.

## Driving it

Seed a project with one approved entry (so it has a usual category) and two stopwatches, then open the page:

```bash
scripts/app-drive.sh start
scripts/app-drive.sh click "Continue"
scripts/app-drive.sh rize -- projects add Cupboard
scripts/app-drive.sh rize -- entries add --from "$(date -v-2d +%F)T09:00" --to "$(date -v-2d +%F)T10:00" -d "Shelf layout" --category Coding --project Cupboard
scripts/app-drive.sh rize -- timers new Headspan
scripts/app-drive.sh rize -- timers new Reading
scripts/app-drive.sh click "AI"
scripts/app-drive.sh wait "What did you work on?"
```

Log a session and confirm it with Enter (the card focuses its "Log" button), then undo it:

```bash
scripts/app-drive.sh fill -r AXTextArea "Message" "log a session of 40 minutes on the Cupboard project yesterday afternoon"
scripts/app-drive.sh key return
scripts/app-drive.sh wait "Log time" 60
scripts/app-drive.sh key return
scripts/app-drive.sh wait "Logged"
scripts/app-drive.sh rize -- --json entries list --period yesterday
scripts/app-drive.sh click "Undo"
scripts/app-drive.sh wait "Undone"
```

A message that needs the person, filled in on the card. Pickers open with a click and take arrow keys and Return; a time field takes one key per segment:

```bash
scripts/app-drive.sh fill -r AXTextArea "Message" "log 40 min on cupbord yesterday arvo"
scripts/app-drive.sh key return
scripts/app-drive.sh wait "Needs you" 60
scripts/app-drive.sh click -r AXComboBox "Category"
scripts/app-drive.sh key down
scripts/app-drive.sh key return
scripts/app-drive.sh fill -r AXTextField "Note" "Shelf hinges"
scripts/app-drive.sh key tab
scripts/app-drive.sh click -r AXDateTimeArea "Start"
scripts/app-drive.sh key 3
scripts/app-drive.sh key tab
scripts/app-drive.sh key 0
scripts/app-drive.sh key 0
scripts/app-drive.sh key tab
scripts/app-drive.sh key p
scripts/app-drive.sh click "Log"
```

Start and pause stopwatches, and undo:

```bash
scripts/app-drive.sh fill -r AXTextArea "Message" "start a timer for headspan"
scripts/app-drive.sh key return
scripts/app-drive.sh wait "Start stopwatch" 60
scripts/app-drive.sh click "Start"
scripts/app-drive.sh wait "Started Headspan"
scripts/app-drive.sh rize -- --json timers list
scripts/app-drive.sh rize -- timers start Reading
scripts/app-drive.sh fill -r AXTextArea "Message" "pause reading"
scripts/app-drive.sh key return
scripts/app-drive.sh wait "Pause stopwatch" 60
scripts/app-drive.sh key return
scripts/app-drive.sh wait "Paused Reading"
```

Dismiss, hand off to Add time, and the setting:

```bash
scripts/app-drive.sh key escape
scripts/app-drive.sh wait "Dismissed. Nothing was changed."
scripts/app-drive.sh click "Edit in Add time"
scripts/app-drive.sh wait "Add entry"
scripts/app-drive.sh click "Add entry"
scripts/app-drive.sh wait "Handed to Add time"
scripts/app-drive.sh key cmd+comma
scripts/app-drive.sh click "Open OpenRize on the AI page"
scripts/app-drive.sh rize -- --json settings get open-on-ai
```

The no-model state: `scripts/app-drive.sh rize -- settings set ai-llm none`, then reopen the page and `wait "No language model is selected"`; set it back with `settings set ai-llm apple`.

## What proves it works

- Log: `entries list` shows the new entry with `status` `pending`, `source` `manual`, the card's project and category, and the start and end the card showed (the captain's sentence on a day with no other entries: yesterday 12:00 to 12:40, placed in the first free afternoon stretch). After Undo the entry is gone from `entries list`.
- Edited card: after filling the needs-you fields the card shows "set by you", the dry run line and the `rize entries add` line, and the saved entry carries the typed values.
- Stopwatch: `timers list` shows `startedAt` set after Start and `null` again after Undo with no new segment; after Pause one more segment, and after Undo the run is open again from its original start with that segment removed.
- Setting: `settings get open-on-ai` is `true` after the click, and a full reload of the window lands on this page with Back disabled.
- `shot` for the card layout, the needs-you state and the receipt.

## Gotchas

- "Message" is both the label's text and the text area's name: use `fill -r AXTextArea "Message"`.
- "Reading your message…" is not actionable, so `find` cannot wait on it; poll `tree` until it is gone before sending the next message. Enter while a message is being read is ignored and leaves the text in the composer.
- Picker options are not actionable elements in the macOS tree: open the picker with `click -r AXComboBox`, then `key down` and `key return`.
- WebKit time fields keep each segment's typing only within one keystroke burst: click the field, then send one `key` per digit and `key tab` between segments.
- Several open cards share button names ("Undo", "Dismiss", "Edit in Add time", "Log"): use `-i N`, counting from the top of the thread.
- The model's answers vary between runs; a misread message gives a card with needs-you fields rather than a wrong value, which is the expected behaviour.

## Not reachable

- The on-device model needs macOS 26 with Apple Intelligence (or a local GGUF); without one only the no-model state can be shown.
- No `rize` command sends a chat message; `rize` reaches the operations the card runs (`entries add --dry-run`, `timers start --dry-run`) and reads the results back.
