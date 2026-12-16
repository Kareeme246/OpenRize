import { execFileSync } from "node:child_process";
import { join } from "node:path";
import type { Checker, Counts } from "./ratchet.ts";

export const PLUGIN = ".grit/no-raw-design-values.grit";
const PREFIX = "raw-design-value:";

export function parseReport(report: string): Counts {
  const counts: Counts = new Map();
  for (const line of report.split(/\r?\n/)) {
    const m = /^::(\w+) title=plugin,file=([^,]+),[^:]*::(.*)$/.exec(line);
    if (!m) continue;
    const [, level, path, message] = m;
    if (path === undefined || message === undefined) continue;
    const file = path.replaceAll("\\", "/");
    if (!message.startsWith(PREFIX))
      throw new Error(`${file}: the design plugin failed: ${message}`);
    if (level !== "warning")
      throw new Error(`${file}: unexpected ${level} from the design plugin`);
    counts.set(file, (counts.get(file) ?? 0) + 1);
  }
  return counts;
}

function lint(root: string): string {
  try {
    return execFileSync(
      process.execPath,
      [
        join(root, "node_modules", "@biomejs", "biome", "bin", "biome"),
        "lint",
        "--only=plugin",
        "--reporter=github",
        "--max-diagnostics=none",
        "--colors=off",
        ".",
      ],
      {
        cwd: root,
        encoding: "utf8",
        maxBuffer: 64 * 1024 * 1024,
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
  } catch (error) {
    const out = error as { message?: string; stdout?: string; stderr?: string };
    throw new Error(
      `biome lint --only=plugin failed: ${out.message ?? ""}\n${out.stdout ?? ""}${out.stderr ?? ""}`,
    );
  }
}

export const design: Checker = {
  name: "design",
  baseline: "scripts/lint-design/baseline.txt",
  unit: "raw design value(s)",
  fix: `Use a theme class or a CSS variable from src/styles/app.css (docs/adr/0060-design-tokens.md); ${PLUGIN} names each one in the editor and in pnpm exec biome lint --only=plugin.`,
  measure(root) {
    return { counts: parseReport(lint(root)), warnings: [] };
  },
};
