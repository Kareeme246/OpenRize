# Appearance is painted before scripts from a hint Rust seeds

Status: Accepted

Date: 2026-11-30

## Context

The saved theme and shape live in `settings.json`, which Rust owns, but the React app only learns them after settings load over IPC. Without a hint, a window would first paint with the wrong theme or shape and then switch. Dark and Rounded are the defaults, so the page needs something it can read synchronously, before any module script runs, that reflects the last saved choice.

## Decision

- An inline script in `index.html` runs before `/src/main.tsx` and sets `data-theme` and `data-shape` on the root element from `localStorage` keys `openrize.theme` and `openrize.shape`, falling back to `dark` and `rounded`.
- `applyAppearance` in `src/lib/settings.ts` owns those keys (`THEME_HINT_KEY`, `SHAPE_HINT_KEY`): it mirrors the loaded settings into them and overwrites the pre-painted attributes as soon as settings load.
- `appearance_init_script` in `src-tauri/core/src/settings.rs` is registered as a `js_init_script` (the `appearance` plugin in `src-tauri/src/lib.rs`), so it runs in every webview before the page's scripts. It reads `settings.json` and seeds the two keys only when they are not already set; an existing copy is left alone.
- That init script is read-only: an unreadable file just falls back to the defaults. `SettingsStore::load` is still the one that quarantines a bad file.

## Consequences

- Rust stays the source of truth; the `localStorage` copy is only a paint hint.
- The key names appear in three places (`index.html`, `settings.ts`, `settings.rs`) and must be changed together.
- Changing the default theme or shape means updating the fallbacks in `index.html` as well.

## Source

- `index.html` - pre-paint appearance `<script>`
- `src-tauri/core/src/settings.rs` - `appearance_init_script`
- `src/lib/settings.ts` - `THEME_HINT_KEY` / `SHAPE_HINT_KEY`
