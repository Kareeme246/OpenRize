# Project and category colours are one shared swatch set

Status: Accepted

Date: 2026-12-02

## Context

Projects and categories each stored their own `#RRGGBB` string, but both sheets offered the same fixed ten colours from `src/lib/palette.ts` and neither let anyone add a colour. People who wanted their own colours had no path to one, and the two sheets could drift apart.

## Decision

- `Settings.swatches` holds one ordered set of hex colours, shared by `ProjectSheet` and `CategorySheet` through `src/components/SwatchPicker.tsx`. It seeds with the ten `PALETTE` colours, so an untouched install looks exactly as it did before.
- The ten colours have one home, `src/lib/palette.json`. `PALETTE` in `src/lib/palette.ts` imports it, and `openrize_core::palette::PALETTE` includes it at compile time for the default `Settings.swatches`, the colours of projects made by CSV import, and the colour `rize projects add` and `rize categories add` pick when no `--color` is given.
- The set holds at most 20. Adding appends; when the set is full the oldest colour is dropped (`withSwatch` in `src/lib/swatches.ts`, `Settings::normalized` in `src-tauri/core/src/settings.rs`).
- New colours come from an in-app popover: a saturation/brightness pad, a hue slider, a `#RRGGBB` field, and an advisory contrast readout against the dark and light panel backgrounds. It never blocks, rewrites or warns with colour alone, and no system colour panel is involved. Colours carry no names; the label is the hex.
- Reset writes the ten defaults back to the set. It never touches `projects.color` or `categories.color`, so nothing already coloured is repainted.
- A colour that is stored on a project or category but absent from the set still renders in the sheet as its own selected swatch, so an existing colour is never silently unselectable.

## Consequences

- Chart series colours stay on `assignColors`/`PALETTE`; this set does not feed them.
- Adding a colour is a settings write, shipped to both sheets through the existing settings-changed event, so no new store, command or file format exists.
- A full set means the oldest colour, defaults included, is the one that goes.

## Source

- `src/lib/palette.json`
- `src-tauri/core/src/palette.rs`
- `src/components/SwatchPicker.tsx`
- `src/lib/swatches.ts`
- `src-tauri/core/src/settings.rs` - `Settings::normalized`
