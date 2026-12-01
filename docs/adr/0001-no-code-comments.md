# Code carries no comments; decisions live in ADRs

Status: Accepted

Date: 2026-11-30

## Context

Two earlier passes (#174, #178) slimmed the code comments, yet about 1,750 comments (3,078 lines) remained. An audit classified every one of them:

- Most restated what the names and code already say, so they cost reading time and went stale silently. Some had already gone stale: sentences cut off by an earlier edit, and references to a module and to "decisions" (A6, T1) recorded nowhere.
- Several excused a workaround and so kept it alive ("keep in step with", "a retired column"), instead of getting it fixed.
- The rest recorded real decisions, scattered over hundreds of files where nobody looking for the reasoning behind a subsystem could find it, and where a refactor could delete it without anyone noticing.

## Decision

- Code carries no comments. A tautology or a stale note is deleted. A comment excusing a workaround is deleted and the workaround becomes a GitHub issue. A decision record becomes an ADR in `docs/adr/`, one file per decision, indexed in `docs/adr/README.md`.
- Where code truly needs a pointer to its ADR, it keeps exactly one line: `See docs/adr/NNNN-title.md`.
- Directives stay, because tools read them or the language expects them: lint suppressions (`biome-ignore`, `@ts-expect-error`) and the comment that gives an `#[allow]` its reason, `SAFETY:` comments and rustdoc `# Safety` sections, clap doc comments (they are the CLI's help text), `MARK:`, tool pragmas (`swift-tools-version`, `/// <reference>`, `shellcheck`, `zizmor`), the version note beside a SHA-pinned GitHub Action, licence headers and ADR pointers.
- `scripts/lint-comments` enforces this in `pnpm verify` with a ratchet: `scripts/lint-comments/baseline.txt` lists the comments that were left on purpose, and the check fails on any comment not listed there, on a listed comment that is gone, and on an ADR pointer to a missing file. `pnpm fix` shrinks the baseline; nothing grows it automatically.
- `.agents/skills/delete-comment/SKILL.md` is the procedure for working a comment off the baseline.

## Consequences

- A contributor who writes a comment sees `pnpm verify` fail with `new-comment` and the choices: say it in code (names, types, tests), write or extend an ADR, or file an issue.
- The reasoning behind a subsystem is read in one ADR instead of being reassembled from comments; ADRs must be kept true when the code they describe changes.
- Adding a comment to the baseline by hand is possible but shows up in review as a growing `baseline.txt`, which is the point.

## Source

- The comment audit of the whole repository, recorded in the pull request that added this ADR.
