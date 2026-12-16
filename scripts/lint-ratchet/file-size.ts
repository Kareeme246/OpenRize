import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type Checker, type Counts, trackedFiles } from "./ratchet.ts";

export const WARN_LINES = 900;
export const MAX_LINES = 1200;
const SOURCES = /\.(ts|tsx|rs|go)$/;

export function lineCount(text: string): number {
  if (text === "") return 0;
  const newlines = text.match(/\n/g)?.length ?? 0;
  return text.endsWith("\n") ? newlines : newlines + 1;
}

export const fileSize: Checker = {
  name: "file-size",
  baseline: "scripts/lint-file-size/baseline.txt",
  unit: "lines",
  floor: MAX_LINES,
  fix: `Split the file so it stays at or under ${MAX_LINES} lines; a baselined file may only shrink, and its exact count is recorded.`,
  measure(root) {
    const counts: Counts = new Map();
    const warnings: string[] = [];
    for (const file of trackedFiles(root)) {
      if (!SOURCES.test(file)) continue;
      const n = lineCount(readFileSync(join(root, file), "utf8"));
      counts.set(file, n);
      if (n > WARN_LINES && n <= MAX_LINES)
        warnings.push(
          `${file}: ${n} lines, over the ${WARN_LINES}-line warning; split it before it reaches ${MAX_LINES + 1}`,
        );
    }
    return { counts, warnings };
  },
};
