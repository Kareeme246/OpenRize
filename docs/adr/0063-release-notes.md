# Release notes are a committed file per version, and the generated body is the fallback

Status: Accepted

Date: 2026-12-10

## Context

The app's **What's new** panel reads the body of the published GitHub release, and the updater
manifest's `notes` field is the same text. The `notes` job in `.github/workflows/release.yml`
generated both from commit messages with `git-cliff --latest --strip header`, so the only place
user-facing notes could exist was the published body itself: they could not be written and reviewed
in the repository before the release was cut, and nothing stopped a raw commit list from shipping.
`v0.10.5` showed what that costs - an internal refactor list reached the published body and had to
be replaced by hand after publishing.

`cliff.toml` is also `CHANGELOG.md`'s configuration (`scripts/changelog.sh`), and the changelog is a
generated output that is never hand-edited. Two shapes were available: a committed notes file that
the workflow prefers over the generated body, or a `cliff.toml` that renders user-facing bullets
directly.

## Decision

- The release body is `docs/releases/<version>.md` whenever that file holds anything but
  whitespace. The `notes` job copies it to `release-notes.md` and does not run git-cliff at all.
- Otherwise the job generates the body with git-cliff exactly as before, so a release without a
  notes file still publishes and nothing about the pipeline can fail for a missing file.
- `cliff.toml`, `scripts/changelog.sh` and `CHANGELOG.md` are untouched. The changelog stays the
  complete generated record of every commit, including the internal ones.
- The file is named after the dispatch input (the version without `v`), so it matches the release
  it describes and needs no index.

The `cliff.toml` shape was rejected because git-cliff renders commit subjects: it can drop or
regroup developer-facing one-liners but it cannot say what a person will notice, which is the whole
text of the problem. Making that configuration user-facing would also strip Refactoring,
Documentation and Tests out of the changelog it shares, and a second cliff configuration would
leave the two renderings structurally diverged with no committed artifact saying what actually
shipped.

## Consequences

- Notes are written, reviewed and committed with the change they describe, and survive the release
  because the tag points at the commit that carries them.
- The release body may differ from that version's `CHANGELOG.md` section, on purpose: the changelog
  stays exhaustive, the body stays user-facing.
- A blank file falls back rather than publishing an empty body.
- A published release is immutable, so a notes file describes an unshipped release only; editing it
  after publishing changes nothing.
- `pnpm verify` does not render the body. The fallback and the preferred path are both exercised by
  hand with a fake version before a workflow change here is trusted.

## Source

- `.github/workflows/release.yml` - the `notes` job's `Select release notes` step
- `docs/releases/README.md` - what a notes file contains
- `RELEASING.md` - where writing it sits in the release procedure
