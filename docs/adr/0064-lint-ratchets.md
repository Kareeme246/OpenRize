# Suppressions, raw design values and file size are held by count ratchets

Status: Accepted

Date: 2026-12-15

## Context

Some rules cannot pass on day one: the code already holds lint suppressions, raw colours and Tailwind arbitrary values, and files far past a readable size. Turning such a rule on as a plain error would block every change until the backlog is gone; leaving it off lets the backlog grow. A rule a tool knows about but the gate never runs is the same as no rule.

## Decision

- `scripts/lint-ratchet` holds three checkers that `pnpm verify` runs. Each counts findings per file against a checked-in baseline (`<file>\t<count>`) that may only shrink:
  - `suppressions` (`scripts/lint-suppressions/baseline.txt`): `biome-ignore`, `eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`, `swiftlint:disable`, `nolint`, `noqa`, `type: ignore`, `shellcheck disable=` and `zizmor: ignore` in comments, and Rust `#[allow(...)]` / `#[expect(...)]` attributes, including inside `cfg_attr`. Comments are found with the `scripts/lint-comments` lexers, so text in strings never counts.
  - `design` (`scripts/lint-design/baseline.txt`): raw colours (hex, `rgb()`, `hsl()`, `oklch()` with literal components), Tailwind arbitrary values (`text-[13px]`) and inline `style` props in `src/`. The detector is the GritQL plugin `.grit/no-raw-design-values.grit`, which Biome runs; it reports at warning level so editors show each finding, and the checker counts its diagnostics from `biome lint --only=plugin`. The gate's main `biome check` skips plugins and fails on any other warning.
  - `file-size` (`scripts/lint-file-size/baseline.txt`): `.ts`, `.tsx`, `.rs` and `.go` files warn past 900 lines and fail past 1,200. A file over the cap is baselined by its exact line count.
- A count above its baseline fails (`over-baseline`), and so does a baseline entry above the current count (`stale-baseline`), so a fix is locked in by the same change that makes it.
- `node scripts/lint-ratchet/cli.ts <checker> --write-baseline` records the current counts; `--shrink` lowers entries and never raises one, and `pnpm fix` runs it.

## Consequences

- Silencing a finding or adding a raw design value is never the cheap path: it fails the gate unless the change also grows a baseline, which a reviewer sees.
- A new colour or size belongs in the tokens in `src/styles/app.css` (see [0060](0060-design-tokens.md)); a runtime value goes onto the element as a CSS variable.
- Working a file off a baseline is a normal refactor: fix the findings, run `pnpm fix`, commit the smaller baseline.

## Source

- `scripts/lint-ratchet/ratchet.ts` - `reconcile`
- `.grit/no-raw-design-values.grit`
- `scripts/verify.sh`
