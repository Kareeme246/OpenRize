import { readFileSync } from "node:fs";
import { join } from "node:path";
import { extractComments, lexerFor } from "../lint-comments/lint.ts";
import { type Checker, type Counts, trackedFiles } from "./ratchet.ts";

const COMMENT_SUPPRESSION =
  /^\s*(biome-ignore(-all|-start)?\b|eslint-disable(-next-line|-line)?\b|@ts-(ignore|expect-error|nocheck)\b|swiftlint:disable\b|nolint\b|noqa\b|type:\s*ignore\b|shellcheck\s+disable=|zizmor:\s*ignore\b)/gm;

const RUST_SUPPRESSION =
  /#!?\[\s*(?:(?:allow|expect)\s*\(|cfg_attr\s*\([^\]]*?\b(?:allow|expect)\s*\()/g;

export function countSuppressions(file: string, raw: string): number {
  const text = raw.replace(/\r\n/g, "\n");
  const comments = extractComments(file, text);
  let n = 0;
  for (const c of comments) n += c.body.match(COMMENT_SUPPRESSION)?.length ?? 0;
  if (file.endsWith(".rs")) {
    const code = text.split("");
    for (const c of comments)
      for (const [a, b] of c.ranges) for (let i = a; i < b; i++) code[i] = " ";
    n += code.join("").match(RUST_SUPPRESSION)?.length ?? 0;
  }
  return n;
}

export const suppressions: Checker = {
  name: "suppressions",
  baseline: "scripts/lint-suppressions/baseline.txt",
  unit: "lint suppression(s)",
  fix: "Fix the finding instead of silencing it; a suppression only lands with a baseline line a reviewer accepts.",
  measure(root) {
    const counts: Counts = new Map();
    for (const file of trackedFiles(root)) {
      if (lexerFor(file) === null) continue;
      const n = countSuppressions(file, readFileSync(join(root, file), "utf8"));
      if (n > 0) counts.set(file, n);
    }
    return { counts, warnings: [] };
  },
};
