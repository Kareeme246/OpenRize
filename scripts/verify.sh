#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

FIX=false
if [[ "${1:-}" == "--fix" ]]; then
  FIX=true
fi

echo "==> biome (frontend lint + format)"
if $FIX; then
  pnpm exec biome check --write .
else
  pnpm exec biome check .
fi

echo "==> tsc (typecheck)"
pnpm exec tsc --noEmit

echo "==> tsc (R2 publisher)"
pnpm exec tsc -p scripts/publish-r2

echo "==> tsc (lib tests)"
pnpm exec tsc -p tsconfig.tests.json

echo "==> tsc (skill lint)"
pnpm exec tsc -p scripts/lint-skills

echo "==> skills (lint)"
node scripts/lint-skills/cli.ts

echo "==> tsc (comments lint)"
pnpm exec tsc -p scripts/lint-comments

echo "==> comments (lint)"
if $FIX; then
  node scripts/lint-comments/cli.ts update
else
  node scripts/lint-comments/cli.ts
fi

echo "==> cargo fmt (backend)"
if $FIX; then
  cargo fmt --manifest-path src-tauri/Cargo.toml --all
else
  cargo fmt --manifest-path src-tauri/Cargo.toml --all -- --check
fi

echo "==> cargo clippy (backend)"
if $FIX; then
  cargo clippy --manifest-path src-tauri/Cargo.toml --workspace --all-targets --fix --allow-dirty --allow-staged -- -D warnings
else
  cargo clippy --manifest-path src-tauri/Cargo.toml --workspace --all-targets --locked -- -D warnings
fi

echo "==> tests (lib)"
pnpm run test:lib

echo "==> tests (skill lint)"
pnpm run test:skills

echo "==> tests (comments lint)"
pnpm run test:comments

echo "==> tests (R2 publisher)"
pnpm run test:publisher

echo "==> cargo test (backend)"
cargo test --manifest-path src-tauri/Cargo.toml --workspace --locked

echo "verify: all checks passed"
