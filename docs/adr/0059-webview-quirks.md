# Layout and CSS work around known WebKit and Chromium quirks

Status: Accepted

Date: 2026-11-30

## Context

The app renders in WebKit on macOS and in Chromium (WebView2) on Windows, and each has quirks that a straightforward stylesheet trips over:

- WebKit drops collapsed table borders under a sticky first column.
- `::-webkit-scrollbar` styles scrollbars in both Chromium and WebKit, but Chromium 121 and later ignore it once the standard `scrollbar-width`/`scrollbar-color` are set.
- In WebKit, text, links and SVG inside a draggable card can themselves become the drag source.

## Decision

- The Entries pivot table in `src/pages/TimeEntries.tsx` uses `border-separate border-spacing-0` with borders on the cells, not collapsed borders, so they survive under the sticky first column.
- `src/styles/app.css` styles slim scrollbars with `::-webkit-scrollbar`, and sets `scrollbar-width: thin` and `scrollbar-color` only inside `@supports not selector(::-webkit-scrollbar)` (Firefox).
- Only the grip starts a timer drag, in WebKit too: `.timer-card` and all its descendants get `-webkit-user-drag: none` and `user-select: none`; only `.timer-drag-handle` gets `-webkit-user-drag: element`. Inputs and textareas in the card stay `user-select: text`, so text fields remain editable.

## Consequences

- Switching that table to `border-collapse` loses the borders under the sticky column in WebKit.
- Setting `scrollbar-width` or `scrollbar-color` unconditionally turns off the custom scrollbars in current Chromium.
- New elements inside a timer card do not need their own drag rules; the descendant rule covers them.

## Source

- `src/pages/TimeEntries.tsx` - pivot `<table>`
- `src/styles/app.css` - `@supports not selector(::-webkit-scrollbar)`
- `src/styles/app.css` - `.timer-card, .timer-card *`
