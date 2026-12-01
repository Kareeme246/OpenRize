# The first-run screen is a marker file and dev tools only simulate

Status: Accepted

Date: 2026-11-30

## Context

The first-run permissions screen should appear once per install, until it is dealt with (allowed or skipped). That fact is about this install, not a preference: it should not show up when the CLI lists settings. Developers also need to test permission and onboarding states by hand, but a dev build shares state with the installed app: `config_dir()` is the same folder for both when `XDG_CONFIG_HOME` is unset, and macOS permissions (TCC) are real system state. A developer control that wrote any of that would change the release app.

## Decision

- `onboarding.rs` keeps a marker file, `permissions-onboarding-done`, in `config_dir()` next to the settings, not in `settings.json`. `finish_onboarding` writes it.
- `onboarding_needed` is true while the marker is missing. Existing installs have no marker, so they see the screen once after the update, and only if Accessibility is off (`onboardingStep` in `src/lib/onboarding.ts` hides it otherwise).
- A dev request to see the screen again is held in memory (`Rerun`), never done by deleting the marker.
- `dev_tools.rs` commands only simulate: they never touch TCC, the onboarding marker or app data. Each one calls `require`, which refuses unless `allowed` passes.
- `allowed` needs a debug build and an identifier that is a sub-identifier of the release one (`.dev`, `.devshotNNNN`, `.driveNNNN`, each with its own app data). The release identifier never qualifies, and a release build never passes (`debug_assertions` off).
- The frontend shows dev tools only when `DEV_TOOLS` (`import.meta.env.DEV`) is true in `src/lib/devTools.ts`; the backend checks again.

## Consequences

- A new dev control must go through `require` and change only simulated or in-memory state.
- Deleting the marker, or writing real permission state, from a dev build would change the user's installed app.
- The frontend flag is a convenience, not a guard; the backend check is what keeps these commands out of release builds.

## Source

- `src-tauri/src/dev_tools.rs` - module docs
- `src-tauri/src/dev_tools.rs` - `allowed`
- `src-tauri/src/onboarding.rs` - module docs
- `src-tauri/src/onboarding.rs` - `Rerun`
- `src-tauri/src/onboarding.rs` - `onboarding_needed`
- `src/lib/devTools.ts` - `DEV_TOOLS`
