# Release notes

One file per release, named after the version without the `v`: `0.10.5.md` is the
body of release `v0.10.5`. Its contents are published verbatim as the GitHub
release body, which is what the app's **What's new** panel shows
(`src/pages/Settings.tsx`) and what the updater manifest's `notes` field carries.

Write it in the release commit, before dispatching the `Release` workflow. When
the file is missing or blank, `release.yml` generates the body from commit
messages with `cliff.toml`, as it always did.

## What belongs here

What a person notices in the app, in their words, newest first. Not commit
subjects: `refactor`, `test`, `ci` and dependency work stay in `CHANGELOG.md`,
which remains the complete generated record of every commit.

```markdown
- Projects and categories now share one custom colour set: add up to 20 of your
  own colours with the picker and use them on either sheet.
- The break reminder no longer freezes the app while its card is open.
```

Plain Markdown, no version heading and no title (the panel and the release page
already show the version), no internal links, no attribution. A published
release is immutable, so a file here describes a release that has not shipped
yet; do not edit it afterwards.

## Why not commit messages

See `docs/adr/0063-release-notes.md`.
