---
name: delete-comment
description: Work a code comment out of OpenRize, or audit many of them - classify each as a tautology, an excuse, stale, or a decision record, then delete it, file an issue for the hack it excuses, or move it into an ADR in docs/adr/, and shrink the comment-lint baseline. Use when pnpm verify fails with new-comment or stale-baseline, when asked to delete, audit or clean up comments, or when the user invokes /delete-comment.
---

# Deleting comments

This repository takes no code comments (`docs/adr/0001-no-code-comments.md`). Every comment is
one of four things, and each has exactly one way out of the code. `scripts/lint-comments`
enforces it in `pnpm verify` with a ratchet baseline. This skill is the whole procedure; nothing
else needs to be read first.

## Find the comments

```sh
pnpm lint:comments            # what verify runs: new comments, gone baseline entries, broken ADR pointers
pnpm lint:comments list       # every comment, directives marked [directive]
pnpm lint:comments list --json
pnpm lint:comments count      # totals, and how many lines deleting the rest would remove
```

`scripts/lint-comments/baseline.txt` lists the comments left on purpose (file, hash, preview).
They are the backlog: work them off one at a time.

## Leave directives alone

The lint already lets these through, and they are not to be deleted: lint suppressions
(`biome-ignore`, `@ts-expect-error`) and the comment giving an `#[allow]` its reason, `// SAFETY:`
comments and rustdoc `# Safety` sections, clap doc comments (they are `rize --help`), `MARK:`,
tool pragmas (`// swift-tools-version`, `/// <reference types>`, `# shellcheck`, `# zizmor:`),
the `# vX.Y.Z` beside a SHA-pinned GitHub Action, licence headers, shebangs, and one-line
`See docs/adr/NNNN-title.md` pointers.

## Classify: read the code first

Read the code the comment sits on, and what calls it, before deciding. A comment that is half
one thing and half another is split: each part takes its own way out.

### Tautology: it only says what the code already says

Delete it. Examples removed from this repository:

- `/** Below this window width the sidebar starts collapsed to leave the page room. */` on
  `const AUTO_COLLAPSE_QUERY = "(max-width: 959px)"` (`src/App.tsx`).
- `// Websites are keyed by domain, not by the browser.` above `assert_eq!(ms("docs.rs"), 10 * MIN)`
  in a test whose name already says it.
- `/* Bundler mode */` section labels in `tsconfig.json`.

A comment whose only job is to say what a literal means is not a tautology, because the code does
not say it: `// FILE_SHARE_READ only` beside `.share_mode(1)`, a bit in `BatteryFlag & 128`, a
retired SQL column written as `0`. Give the literal a name, or record its meaning in an ADR and
leave a pointer beside it.

If deleting it would make the code hard to follow, the fix is in the code: a better name, a
named constant (`const ERROR_SHARING_VIOLATION: i32 = 32` instead of `// ...` beside `32`), a
smaller function, a test that states the behaviour. Do that in its own change when it alters
code, not silently in a comment cleanup.

### Stale: it describes code or behaviour that no longer exists

Delete it (and check whether the code it misleads about needs an issue). Examples removed here:

- `// The tail, if any, becomes its own entry; the live session's`: a sentence an earlier edit cut
  off mid-way (`src-tauri/core/src/activity/claim.rs`).
- A migration doc naming `agents/mod.rs`, a module deleted along with the feature.
- References to "decision A6" and "decision T1" that were never recorded anywhere (A6 is now
  `docs/adr/0033-store-ownership.md`).

### Excuse: it lets a hack stand

The code could be straightforward, and the comment explains why it is not yet. Delete the
comment and file an issue with `gh-axi issue create --title ... --body-file ...` naming the file
and line (a permalink to the commit before your change), what the hack is, and why it should be
fixed. Do not fix it in the comment cleanup unless it is a one-line, zero-risk change. Examples:

- `VALUES (?1, ?2, 0, NULL, ?3, ?4)", // accumulated_ms is a retired column`: every new timer
  writes 0 into a dead NOT NULL column (#184).
- "keep in step with" and "mirrors" notes over logic or constants copied between languages:
  the merge-neighbour rule in `merge.ts` and `activity.rs` (#186), confidence thresholds (#187),
  the CLI's copy of the palette (#188), the prompt built in both Rust and Swift (#185).

**Honesty check.** Before calling something an excuse, ask whether it could really be
straightforward. When the awkwardness is inherent to the platform or the requirement, it is a
decision record, not an excuse, and filing an issue would be noise. Examples that are not
excuses: the Windows updater plugin exits the process without `RunEvent::Exit`, so state is
flushed before handing over (`docs/adr/0055-updater.md`); AppKit offers no public way to stop a
panel click activating the app, so a private selector is used only when present
(`docs/adr/0043-floating-panels.md`); NSIS cannot read a Rust constant, so the Run value name
is written in both `hooks.nsh` and `login_item/windows.rs` (`docs/adr/0006-windows-installer.md`).

### Decision record: an important, non-obvious choice

Something a careful maintainer would otherwise "simplify" and break. Move it into an ADR and
delete the comment. First look in `docs/adr/README.md` for an ADR that already covers the
decision and extend it; write a new one only for a new decision. Examples moved here:

- `# Top level and unindented: the release workflow reads this line` in `install.sh` became
  `docs/adr/0005-install-sh.md`.
- The NSIS `/TIMEOUT` and ASCII-only notes in `src-tauri/windows/hooks.nsh` became
  `docs/adr/0006-windows-installer.md`.

Where the code truly needs a pointer (two files that must change together, a line another tool
reads, a literal the code cannot name yet), leave exactly one line, in the file's comment syntax:
`// See docs/adr/0006-windows-installer.md`.

## ADR shape

`docs/adr/NNNN-kebab-title.md`, numbered after the highest existing one, and added to the table
in `docs/adr/README.md`:

```markdown
# <Title stating the decision>

Status: Accepted

Date: YYYY-MM-DD

## Context

## Decision

## Consequences

## Source

- `path/to/file` - `symbol the comment sat on`
```

Write only what the comment says and the code confirms; drop any claim the code contradicts.
Use a plain hyphen, never an em dash.

## Shrink the baseline

`pnpm fix` runs `pnpm lint:comments update`, which drops baseline entries whose comment is gone
and re-keys ones that moved to another file. It never adds an entry. Then `pnpm verify` must be
clean. Commit `scripts/lint-comments/baseline.txt` with the deletions.

Adding a comment to the baseline is a hand edit (take the hash from
`pnpm lint:comments list --json`) that reviewers will see; prefer every other way out.

## What a contributor sees

A new comment fails `pnpm verify`:

```text
src/foo.ts:12: new-comment: new comment. This repository takes no new comments: make the code say it, move a decision to docs/adr/ (leaving at most "See docs/adr/NNNN-title.md"), or file an issue for a workaround. See .agents/skills/delete-comment/SKILL.md
```

Deleting a baselined comment without running `pnpm fix` fails with `stale-baseline`; a pointer to
an ADR that does not exist fails with `missing-adr`.

## Reporting an audit

For a sweep over many comments, record a table grouped by classification with counts, one row
per comment (file, symbol, one-line reason, action: deleted, issue #, ADR, kept), and the before
and after numbers from `pnpm lint:comments count`.
