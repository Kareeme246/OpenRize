# Releasing

Tags are plain semver: `vX.Y.Z` (e.g. `v0.3.4`). Every user-facing change
bumps the patch version in the same pull request and uses a Conventional Commit
subject. See `cliff.toml` for the commit categories and `AGENTS.md` for the
project-wide rule.

Before tagging, run a maintenance pass of the verification skill
(`.agents/skills/drive-app/references/maintenance.md`) and keep its coverage table with the
release notes handoff.

To cut a release:

1. On `main`, regenerate and commit the changelog:
   ```sh
   ./scripts/changelog.sh
   git add CHANGELOG.md
   git commit -m "docs: update changelog for vX.Y.Z"
   ```
   `CHANGELOG.md` is generated from git history; do not edit it by hand.
2. Write the user-facing notes for this version in `docs/releases/<version>.md`
   (`docs/releases/README.md` says what belongs there), and commit them with the
   changelog. That file becomes the published release body, which is the app's
   **What's new** panel, and the updater's `notes`. Without it the workflow
   generates the body from commit messages, so a release can still ship, but the
   body then reads like a commit list. A published release is immutable, so edit
   the file before dispatching, never after.
3. Push the release commit to `main`. In GitHub Actions, run the `Release`
   workflow on `main` with `version` set to `X.Y.Z` (without `v`). Dispatched
   from any other branch or tag, it skips every job and releases nothing. It must
   match `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`,
   `src-tauri/cli/Cargo.toml`, and `src-tauri/core/Cargo.toml`
   (`./scripts/bump-version.sh` updates them all). The workflow creates the tag
   or verifies an existing tag points at that commit, and refuses an existing
   GitHub release to avoid mixing asset sets.
4. Select `macos_arm` (default on), `windows` (default off), and `scope`
   (`standard` by default; `comprehensive` also includes the zipped macOS
   `.app`). At least one platform must be selected. Leave `r2` off for the
   existing GitHub-releases-only path, or turn it on to also update the
   website's installers after the GitHub release is published (setup below).
5. Watch the `Release` workflow. It publishes `docs/releases/<version>.md` as the
   release body when that file exists and `cliff.toml`'s generated notes when it
   does not, and publishes precisely the selected platforms' assets and
   `latest.json`.
   macOS includes the signed, notarized `.dmg` and updater's
   `openrize.app.tar.gz`; Windows includes the unsigned NSIS installer. Both
   updater artifacts have minisign signatures, and so does the `.dmg` (from
   0.10.3), signed with the same updater key. `install.sh` installs the CLI
   from that same `openrize.app.tar.gz`, so there is no separate CLI download.

Publishing a release ships it to every installed copy: the app checks
`releases/latest/download/latest.json` hourly (see `src-tauri/src/updater.rs`)
and offers the update in the sidebar and Settings. Drafts and pre-releases are
never offered, because `releases/latest` skips them.

`latest.json` is not signed, so the updater ties it to the artifact instead:
`requireSignedVersion` in `tauri.conf.json` makes the app refuse an update whose
signature does not name the version `latest.json` announces. `tauri bundle`
(Tauri CLI 2.12 or newer) writes that version into each updater signature. If
an updater artifact is ever signed by hand, pass `--app-version <version>` to
`tauri signer sign`, or installed copies will reject the update.

## Optional website publishing (R2)

The `r2` dispatch checkbox defaults to **false**. Turning it on publishes to
**GitHub Releases and R2**, using the same platform selection. Select both
platforms if both should be available on the website: the new website manifest
lists only the selected platforms, not installers from an older version.
The app's in-app updater still uses GitHub, regardless of this checkbox.

Both entry points use the single `publish-r2.yml` workflow. During a normal
release it runs only after GitHub publishing succeeds. To publish an existing
release without rebuilding, run **Publish website installers (R2)** in GitHub
Actions, enter its version (for example `0.9.20`), select the platforms, and
explicitly turn `r2` on. This standalone dispatch does not create a tag, build
installers, or change the GitHub release. Leaving `r2` off does nothing.

Both entry points require a published stable release and every selected
installer. They download the installers into an isolated directory and fail
on missing assets, HTTP errors, or truncated downloads before invoking the
publisher. This is important because the publisher's own
default GitHub-download mode permits missing platforms; the workflow instead
passes the complete staged directory with `--dir`.

Uploads use the publisher in `scripts/publish-r2/` (`pnpm publish-r2`, or
`node scripts/publish-r2/cli.ts`), which has no dependencies beyond Node. It
validates installer formats and refuses an installer that lacks the updater
key's minisign signature for that exact version's file (the `.sig` asset beside
it; required for Windows always and for the DMG from 0.10.3), uploads under `openrize/releases/<version>/`, and
reads every installer back to verify its size and SHA-256 before publishing the
version manifest and finally `openrize/current.json`. A failed installer upload
or verification cannot advance the current pointer. R2 jobs serialize across
versions, and the publisher refuses accidental downgrades. No Worker deployment
or deletion of previous releases is involved by default. Flags: `--version`,
`--dir`, `--remote` or `--local` (plain files under `--persist-to`, default
`.r2-local`), `--no-current` (stage without promoting), `--promote` (make an
already published version current, for rollback), `--purge` (delete the
previous release once the new one is current) and `--bucket`.

The manifest format is byte-compatible with what the website already parses
(`manifest.ts` is a straight port of the website's reader); do not change it
without changing the website too.

Add these two **OpenRize repository Actions secrets** in Settings > Secrets and
variables > Actions before opting in:

| Secret | Value and minimum access |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Cloudflare API token with **Account > Workers R2 Storage > Edit** (`Workers R2 Storage Write`), scoped to only the account owning `offline-studios-downloads`. This includes object read-back and write access. No Workers Scripts, DNS, or zone permissions are needed. |
| `CLOUDFLARE_ACCOUNT_ID` | The Cloudflare account ID owning that bucket. It is an identifier, not a credential, but this workflow reads it from an Actions secret for consistent configuration. |

The bucket name is fixed to `offline-studios-downloads`; there is no additional
bucket ID, S3 access key, or S3 secret to configure. The publisher calls
Cloudflare's REST API directly (the same object endpoints `wrangler r2 object`
uses). Its account-scoped R2 Edit permission is broader than one bucket;
R2's bucket-scoped **Object Read & Write** tokens are S3-only and do not work
with this publisher. See Cloudflare's [R2 token permissions][r2-tokens].

Nothing is installed in the R2 job, so no dependency code runs beside the
credentials, which are provided only to the publish step and are not needed
when `r2` is off.

If R2 fails, the GitHub release remains published. Failures before promotion
leave the old website pointer unchanged; an error reading the pointer back
could happen after promotion, so inspect the logs before retrying. Fix the
cause and use Actions' **Re-run failed jobs** or the standalone R2 dispatch,
not a fresh `Release` dispatch (which correctly refuses an existing GitHub
release). Versions with a published R2 manifest are immutable; if a failure
occurred after writing that manifest, deliberate promotion/recovery is an
operator action with `--promote` (or a fresh `--no-current` stage) from `scripts/publish-r2/`, not an option in this workflow.

[r2-tokens]: https://developers.cloudflare.com/r2/api/tokens/#permissions

## Local build

To build the app on your own Mac, without publishing anything:

```sh
pnpm install --frozen-lockfile
pnpm tauri build
```

`scripts/tauri.sh` drops the updater artifacts when `TAURI_SIGNING_PRIVATE_KEY` is
unset, so a source build never offers to update itself. The bundle is written to
`src-tauri/target/release/bundle/`: `macos/openrize.app` (version from
`tauri.conf.json`) and `dmg/openrize_<version>_aarch64.dmg`.

A local build is not notarized. Without `APPLE_SIGNING_IDENTITY` the bundler leaves
the app without a bundle signature: `Contents/_CodeSignature` is absent,
`codesign --verify` fails and `spctl -a` rejects it. It still launches from where it
was built and from any copy that does not carry a quarantine attribute. A copy that
does (`xattr -p com.apple.quarantine openrize.app`) is refused as "damaged" with no
Open Anyway button, because nothing was notarized. Copying over SSH, a network share
or a USB drive does not set that attribute; otherwise clear it with
`xattr -dr com.apple.quarantine openrize.app`.

The DMG step drives Finder through AppleScript and can time out in an unattended
session (`Finder got an error: AppleEvent timed out` from `bundle_dmg.sh`). The
`.app` is complete at that point; hand it over with
`ditto -c -k --sequesterRsrc --keepParent openrize.app openrize.app.zip`.

## Build inputs

Releases build from locked inputs: `pnpm install --frozen-lockfile`, `cargo --locked` (a stale
`Cargo.lock` fails `pnpm verify` and the release build), and the Rust version in
`rust-toolchain.toml`, which rustup installs on the runners and on your machine. Bump that version
on purpose, in its own change. Release notes come from a git-cliff archive that `release.yml`
checks against a committed SHA-256; to upgrade git-cliff, change the version and the digest together.

Each build job compiles first with no secrets (`pnpm tauri build --no-bundle`) and only then runs
`pnpm tauri bundle` with the signing keys, so dependency build scripts never see them. Keep it that
way when editing the workflow.

## Repository settings

These protect the release pipeline and cannot be set from a pull request. The owner sets them once
in the repository's Settings:

- [ ] **Environment `release`** (Environments). The macOS and Windows build jobs already run in
      it; GitHub creates it empty on the first run. Limit its deployment branches to `main`, then
      move the eight signing secrets below from repository secrets into it and delete the repository
      copies. Until then any workflow file on any branch can read them. If R2 publishing is set up,
      its two Cloudflare secrets are still repository secrets; moving them needs `publish-r2.yml`
      to name the environment too.
- [ ] **Ruleset for `main`** (Rules > Rulesets): require a pull request, block force pushes and
      deletion.
- [ ] **Ruleset for `v*` tags**: block updates and deletion, so a release tag cannot be moved. Leave
      creation open, because the `Release` workflow creates the tag with its own token.
- [ ] **Immutable releases** (General > Releases), so published assets and `latest.json` cannot be
      replaced. The pinned release action uploads the assets before it publishes, so the
      workflow needs no change.
- [ ] **Require actions to be pinned to a full-length commit SHA** (Actions > General). Every
      workflow here already complies.

## Signing and notarization secrets

The release workflow signs with a Developer ID Application certificate and
notarizes with an App Store Connect API key. It needs these secrets, as repository
secrets (Settings > Secrets and variables > Actions) or, better, in the `release`
environment (see above):

| Secret | Value |
| --- | --- |
| `APPLE_CERTIFICATE` | base64 of the exported Developer ID Application `.p12` |
| `APPLE_CERTIFICATE_PASSWORD` | password chosen when exporting the `.p12` |
| `APPLE_SIGNING_IDENTITY` | e.g. `Developer ID Application: Name (TEAMID)` |
| `APPLE_API_KEY` | App Store Connect API key ID |
| `APPLE_API_ISSUER` | App Store Connect issuer ID |
| `APPLE_API_PRIVATE_KEY` | full contents of the `AuthKey_<KEYID>.p8` file |
| `TAURI_SIGNING_PRIVATE_KEY` | full contents of the updater's minisign private key |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | password chosen when generating that key |

`install.sh` only accepts a CLI notarized and signed by team `Z899WY5Y94`, and
the release workflow runs that same check on the bundled `rize` before publishing. If the signing
identity's team ever changes, update the requirement in `install.sh`.


The app's hardened-runtime entitlements live in `src-tauri/Entitlements.plist`
and privacy prompt strings in `src-tauri/Info.plist`; any new API that macOS
gates behind an entitlement (Apple Events, camera, etc.) must be added there or
it silently fails in signed builds.
