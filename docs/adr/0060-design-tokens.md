# Colours come from semantic tokens and a name-hashed palette

Status: Accepted

Date: 2026-11-30

## Context

The UI has a dark default theme, a light theme, user-chosen accent colours and several size modes. Raw colours in components would have to be rewritten for each of those. Charts need categorical colours for entities that have no colour of their own, such as apps and clients; assigning them by chart rank would give the same app a different colour whenever its rank changed. Tailwind's arbitrary pixel font sizes (`text-[12px]`) ignore the root rem size, so they would not follow the size modes.

## Decision

- `src/styles/app.css` defines semantic tokens on `:root` (`--bg-*`, `--fg-*`, `--line*`, `--accent*`, `--cat-*` and others). Components use these, never raw colours.
- Dark is the default on `:root`; `:root[data-theme="light"]` overrides it. Accent tokens are set at runtime (`applyAppearance` in `src/lib/settings.ts` sets `--accent`, `--accent-dim`, `--accent-soft`, `--accent-rgb`, `--accent-fg`).
- `--ui-scale` is set per `data-size-mode`, and every arbitrary pixel text size used in the app (`.text-[9px]` through `.text-[28px]`) is redefined as `calc(<px> * var(--ui-scale))`.
- `src/lib/palette.ts` holds the muted categorical `PALETTE`. Entities without a colour of their own hash into it by name (`assignColors`), so colour follows the entity, not its chart rank.

## Consequences

- A new colour belongs in the tokens (with values for both themes), not in a component.
- A new arbitrary pixel text size needs a matching `--ui-scale` rule in `app.css`, or it will not scale with the size mode. New raw colours, arbitrary values and inline styles are refused by the design ratchet ([0064](0064-lint-ratchets.md)); the existing ones are baselined to be moved onto named tokens.
- Colouring chart series by index instead of `assignColors` would make an entity change colour between views.

## Source

- `src/lib/palette.ts` - `PALETTE`
- `src/styles/app.css` - `:root`
- `src/styles/app.css` - `.text-[9px]` (scaled text sizes)
