import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export type Counts = Map<string, number>;

export interface Measurement {
  counts: Counts;
  warnings: string[];
}

export interface Checker {
  name: string;
  baseline: string;
  unit: string;
  fix: string;
  floor?: number;
  measure(root: string): Measurement;
}

export interface Finding {
  file: string;
  rule: "over-baseline" | "stale-baseline";
  message: string;
}

export function trackedFiles(root: string): string[] {
  const out = execFileSync(
    "git",
    [
      "-C",
      root,
      "ls-files",
      "--cached",
      "--others",
      "--exclude-standard",
      "-z",
    ],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  return [...new Set(out.split("\0").filter(Boolean))]
    .filter((f) => existsSync(join(root, f)))
    .sort();
}

export function parseBaseline(text: string): Counts {
  const counts: Counts = new Map();
  for (const [index, line] of text.split("\n").entries()) {
    if (line.trim() === "") continue;
    const [file, raw, ...rest] = line.split("\t");
    const value = Number(raw);
    if (
      file === undefined ||
      file === "" ||
      rest.length > 0 ||
      !Number.isInteger(value) ||
      value <= 0
    )
      throw new Error(`baseline line ${index + 1} is not "<file>\\t<count>"`);
    counts.set(file, value);
  }
  return counts;
}

export function formatBaseline(counts: Counts, floor = 0): string {
  return [...counts]
    .filter(([, n]) => n > floor)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([file, n]) => `${file}\t${n}\n`)
    .join("");
}

export function shrink(actual: Counts, baseline: Counts, floor = 0): Counts {
  const kept: Counts = new Map();
  for (const [file, allowed] of baseline) {
    const n = Math.min(actual.get(file) ?? 0, allowed);
    if (n > floor) kept.set(file, n);
  }
  return kept;
}

export function reconcile(
  checker: Pick<Checker, "name" | "unit" | "fix" | "floor">,
  actual: Counts,
  baseline: Counts,
): Finding[] {
  const floor = checker.floor ?? 0;
  const findings: Finding[] = [];
  for (const [file, n] of actual) {
    const allowed = baseline.get(file) ?? 0;
    if (n > floor && n > allowed)
      findings.push({
        file,
        rule: "over-baseline",
        message: `${n} ${checker.unit}, the baseline allows ${allowed}. ${checker.fix}`,
      });
  }
  for (const [file, allowed] of baseline) {
    const n = actual.get(file) ?? 0;
    if (n < allowed)
      findings.push({
        file,
        rule: "stale-baseline",
        message: `${n} ${checker.unit}, the baseline still says ${allowed}. Lock in the drop: node scripts/lint-ratchet/cli.ts ${checker.name} --write-baseline (pnpm fix does it)`,
      });
  }
  return findings.sort((a, b) =>
    a.file < b.file ? -1 : a.file > b.file ? 1 : 0,
  );
}

export function readBaseline(root: string, checker: Checker): Counts {
  const path = join(root, checker.baseline);
  return existsSync(path)
    ? parseBaseline(readFileSync(path, "utf8"))
    : new Map();
}

export function writeBaseline(
  root: string,
  checker: Checker,
  counts: Counts,
): void {
  const path = join(root, checker.baseline);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, formatBaseline(counts, checker.floor ?? 0));
}

export function total(counts: Counts, floor = 0): number {
  let sum = 0;
  for (const n of counts.values()) if (n > floor) sum += n;
  return sum;
}
