# The R2 publisher trusts only signed installers and never exposes a partial release

Status: Accepted

Date: 2026-11-30

## Context

The website serves installers from an R2 bucket, laid out as `openrize/releases/<version>/<installer>`, `openrize/releases/<version>/manifest.json` and a shared `openrize/current.json`. The publisher (`scripts/publish-r2`) runs with Cloudflare credentials. Forces:

- The GitHub release itself is not trusted as proof that an installer is genuine.
- A genuine installer from another release must not be passed off as this one.
- Visitors must never see a manifest pointing at a missing build, and `current.json` is shared across versions.
- The publisher's default GitHub download path permits missing platforms.
- The website keeps its own copy of `parseManifest`.

## Decision

- An installer must carry the updater key's minisign signature (the `pubkey` in `tauri.conf.json`), made for this version's file. `checkInstaller` enforces it; only DMGs older than `DMG_SIGNED_SINCE` pass on a format check alone.
- `verifyMinisign` accepts only minisign's prehashed form (`ED`, BLAKE2b-512), the one Tauri writes, and returns the trusted comment, which the signature also covers.
- Tauri signs `file:<name>` into the trusted comment and the name carries the version, so `checkInstaller` requires that entry (compared case-insensitively, the only way it may differ).
- The release workflow signs the DMG with the updater key in step "Sign the DMG with the updater key", because the bundle step signs only the updater tarball.
- `publishRelease` writes in order: installers (each read back and hash-checked), then the version manifest, then `current.json` last.
- Releases are kept by default. Only with `--purge`, and only after the new release is current and read back, is the previous one deleted, and never a key outside the previous release's folder or one the new release uses.
- The `publish-r2` workflow job uses a fixed `concurrency` group (`openrize-r2-publish`, no cancel), so two promotions never race on `current.json`.
- The workflow stages every selected installer itself (step "Require the public release and download every selected installer") and fails if any is missing, instead of relying on the publisher's download path.
- The publisher imports only Node built-ins and runs as TypeScript on Node 24, so the job installs nothing and no dependency or lifecycle script runs beside the Cloudflare credentials. `manifest.ts` stays import-free so Node can run it.

## Consequences

- The manifest format must stay byte-identical with the website's `parseManifest` copy; change both together.
- Adding an npm dependency to `scripts/publish-r2` would require an install step next to the credentials, which this design avoids.
- Removing the DMG signing step in `release.yml` makes new DMGs unpublishable.
- Reordering the uploads, or purging before `current.json` reads back, can expose a release with missing files.

## Source

- `.github/workflows/publish-r2.yml` - `publish-r2` job `concurrency`
- `.github/workflows/publish-r2.yml` - step "Require the public release and download every selected installer"
- `.github/workflows/publish-r2.yml` - `actions/checkout` step before "Upload, verify, then make the website release current"
- `.github/workflows/release.yml` - `macos` job, step "Sign the DMG with the updater key"
- `scripts/publish-r2/manifest.ts` - module docs
- `scripts/publish-r2/minisign.ts` - `verifyMinisign`
- `scripts/publish-r2/publish.ts` - `checkInstaller`
- `scripts/publish-r2/publish.ts` - `checkInstaller` (signed file name check)
- `scripts/publish-r2/publish.ts` - `publishRelease`
- `scripts/publish-r2/publish.ts` - `publishRelease` (purge, step 5)
- `scripts/publish-r2/publish.ts` - `publishRelease` (purge key guard)
