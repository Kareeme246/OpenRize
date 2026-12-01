# A window whose privacy cannot be told counts as private

Status: Accepted

Date: 2026-11-30

## Context

Private-window detail is erased and never learned from (see ADR 0019), so the cost of a wrong answer is lopsided: a private window taken as normal leaks its titles and URLs into stored data, while a normal window taken as private only loses some detail. Browsers expose privacy differently. Firefox-family browsers and Safari say it only in the window title, and the marker text depends on the UI language. Chromium browsers on macOS report their mode through an AppleScript answer that may never come (not asked, no Automation permission, hung, timed out), and their title marker is also language-dependent. On Windows, Edge and Firefox mark the title, but Chrome's Incognito is only in the window's accessible name.

## Decision

- `title_marks_private` in `src-tauri/core/src/capture.rs` matches the localized markers:
  - `FIREFOX_PRIVATE_SUFFIXES`: what Firefox-family browsers append to a private window's title, in every locale Zen ships (from Zen 1.x `browser.ftl`). A private window always ends with it; a normal one ends with the brand.
  - `SAFARI_PRIVATE_SUFFIXES`: the text Safari's accessibility title adds after the window's own title in its `%@, Private Browsing` format, in every locale Safari 27 ships (`-[BrowserWindow accessibilityTitle]`, Safari.framework `Localizable.strings`). Thai is the one locale that puts it before the title (`SAFARI_PRIVATE_PREFIX_TH`).
- `window_is_private` (macOS) never takes a browser whose mode cannot be told as normal: a Chromium window is private unless its script answer said `normal`, and a Firefox-family or Safari window with no readable title is private. Since those two say it in the title alone, an unanswered script costs them only the URL, not the title.
- On Windows, `is_private_window` (`src-tauri/src/capture/windows/address_bar.rs`) lets the title settle most cases (Edge `[InPrivate]`, Firefox `Private Browsing`); Chrome's Incognito comes from the accessible name, which the address-bar worker reads once. It never waits: until the worker has read it, the title's answer stands.

## Consequences

- New browser localizations must be added to the suffix lists, or their private windows fall back on the script answer or the title check.
- Over-marking is accepted: some normal windows lose their URL or title detail when a browser cannot be asked.
- Changing `window_is_private` to default to normal would leak private browsing into stored data.

## Source

- `src-tauri/core/src/capture.rs` - `FIREFOX_PRIVATE_SUFFIXES`
- `src-tauri/core/src/capture.rs` - `SAFARI_PRIVATE_SUFFIXES`
- `src-tauri/core/src/capture.rs` - `window_is_private`
- `src-tauri/src/capture/windows/address_bar.rs` - `is_private_window`
