import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { design } from "./design.ts";
import { fileSize } from "./file-size.ts";
import {
  type Checker,
  readBaseline,
  reconcile,
  shrink,
  total,
  writeBaseline,
} from "./ratchet.ts";
import { suppressions } from "./suppressions.ts";

const CHECKERS: Checker[] = [suppressions, design, fileSize];

const USAGE = `usage: node scripts/lint-ratchet/cli.ts <checker> [options]

Ratchets: each checker counts its findings per file against a checked-in
baseline that may only shrink. A count above its baseline fails, and so does a
baseline entry above the current count (a stale entry), so every fix is locked in.

Checkers:
${CHECKERS.map((c) => `  ${c.name.padEnd(13)} ${c.unit}, baseline ${c.baseline}`).join("\n")}

Options:
  --write-baseline  record the current counts as the baseline
  --shrink          lower baseline entries to the current counts, never raise
                    one (run by pnpm fix)
  --root DIR        check another tree (default: this repository)
  -h, --help        show this help

Exit codes: 0 clean, 1 findings, 2 bad usage.`;

function usageError(message: string): never {
  console.error(`error: ${message}\n\n${USAGE}`);
  process.exit(2);
}

function parseCommandLine() {
  try {
    return parseArgs({
      options: {
        "write-baseline": { type: "boolean", default: false },
        shrink: { type: "boolean", default: false },
        root: { type: "string" },
        help: { type: "boolean", short: "h", default: false },
      },
      allowPositionals: true,
    });
  } catch (error) {
    return usageError(error instanceof Error ? error.message : String(error));
  }
}

const { values, positionals } = parseCommandLine();
if (values.help) {
  console.log(USAGE);
  process.exit(0);
}
if (positionals.length !== 1) usageError("name exactly one checker");
const checker = CHECKERS.find((c) => c.name === positionals[0]);
if (!checker) usageError(`unknown checker "${positionals[0]}"`);
if (values["write-baseline"] && values.shrink)
  usageError("--write-baseline and --shrink do not combine");

const root = resolve(
  values.root ?? join(dirname(fileURLToPath(import.meta.url)), "..", ".."),
);
const floor = checker.floor ?? 0;
const { counts, warnings } = checker.measure(root);
for (const w of warnings) console.log(`warning: ${w}`);

if (values["write-baseline"]) {
  writeBaseline(root, checker, counts);
  console.log(
    `${checker.name}: baseline records ${total(counts, floor)} ${checker.unit}`,
  );
  process.exit(0);
}

let baseline = readBaseline(root, checker);
if (values.shrink) {
  baseline = shrink(counts, baseline, floor);
  writeBaseline(root, checker, baseline);
}
const findings = reconcile(checker, counts, baseline);
for (const f of findings) console.log(`${f.file}: ${f.rule}: ${f.message}`);
console.log(
  findings.length === 0
    ? `${checker.name}: ok (${total(baseline)} baselined ${checker.unit} left)`
    : `${checker.name}: ${findings.length} problem(s)`,
);
process.exit(findings.length === 0 ? 0 : 1);
