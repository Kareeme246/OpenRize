# The skills lint path rule covers only the verification skills

Status: Accepted

Date: 2026-11-30

## Context

`scripts/lint-skills/lint.ts` checks that repository paths named in skill files exist. Some skills name, in prose, paths that live outside this repository; the check cannot resolve those and would report them as broken.

## Decision

- The `path` rule (`rulePath`) runs only on files under `PATH_RULE_SCOPES`: `.agents/skills/drive-app/` and `.agents/skills/drive-app-windows/`. These are the verification skills, and the feature map (`FEATURES_DIR`, under `drive-app/references/features`) is inside that scope.
- Every other skill file still gets the link, placeholder and command rules, but not the path rule.

## Consequences

- Paths in the verification skills and feature map are guaranteed to resolve; paths in other skills are not checked.
- Adding a skill to `PATH_RULE_SCOPES` is only safe if it names no paths outside the repository.

## Source

- `scripts/lint-skills/lint.ts` - `PATH_RULE_SCOPES`
