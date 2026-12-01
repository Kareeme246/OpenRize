import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  BASELINE,
  type Comment,
  collect,
  count,
  formatBaseline,
  parseBaseline,
  reconcile,
  SKILL,
} from "./lint.ts";

const USAGE = `usage: node scripts/lint-comments/cli.ts [command] [options]

Refuses new code comments. Every comment that survives is listed in ${BASELINE};
the list may only shrink. Directives always pass: lint suppressions and their
reasons, SAFETY and # Safety notes, MARK, tool pragmas, Action version pins,
clap help text, licence headers and one-line "See docs/adr/NNNN-title.md" pointers.

Commands:
  check     fail on a comment the baseline does not list, or a baseline entry
            whose comment is gone (default)
  update    rewrite the baseline to the listed comments that still exist; it
            never adds one (run by pnpm fix)
  list      print every comment with its file, line and whether it is a directive
  count     print how many comments and comment lines there are

Options:
  --json      machine-readable output
  --root DIR  check another tree (default: this repository)
  -h, --help  show this help

Exit codes: 0 clean, 1 findings, 2 bad usage.

How to delete a comment instead: ${SKILL}`;

function usageError(message: string): never {
  console.error(`error: ${message}\n\n${USAGE}`);
  process.exit(2);
}

function parseCommandLine() {
  try {
    return parseArgs({
      options: {
        json: { type: "boolean", default: false },
        root: { type: "string" },
        help: { type: "boolean", short: "h", default: false },
      },
      allowPositionals: true,
    });
  } catch (error) {
    return usageError(error instanceof Error ? error.message : String(error));
  }
}

function readBaseline(root: string): string {
  try {
    return readFileSync(join(root, BASELINE), "utf8");
  } catch {
    return "";
  }
}

function describe(c: Comment): string {
  const flat = c.body.replace(/\s+/g, " ");
  return `${c.file}:${c.line}${c.directive ? " [directive]" : ""}: ${flat.length > 100 ? `${flat.slice(0, 99)}…` : flat}`;
}

const { values, positionals } = parseCommandLine();
if (values.help) {
  console.log(USAGE);
  process.exit(0);
}
const command = positionals[0] ?? "check";
if (!["check", "update", "list", "count"].includes(command))
  usageError(`unknown command "${command}"`);
if (positionals.length > 1)
  usageError(`unexpected argument "${positionals[1]}"`);

const root = resolve(
  values.root ?? join(dirname(fileURLToPath(import.meta.url)), "..", ".."),
);
const comments = collect(root);

if (command === "list") {
  if (values.json)
    console.log(
      JSON.stringify(comments.map(({ ranges: _ranges, ...rest }) => rest)),
    );
  else for (const c of comments) console.log(describe(c));
  process.exit(0);
}

if (command === "count") {
  const counts = count(root, comments);
  if (values.json) console.log(JSON.stringify(counts));
  else
    console.log(
      [
        `files with comments:      ${counts.files}`,
        `comments:                 ${counts.comments}`,
        `lines holding a comment:  ${counts.commentLines}`,
        `  of which directives:    ${counts.directiveLines}`,
        `comment-only lines that deleting every non-directive comment removes: ${counts.removableLines}`,
      ].join("\n"),
    );
  process.exit(0);
}

const { findings, kept } = reconcile(
  root,
  comments,
  parseBaseline(readBaseline(root)),
);

if (command === "update") {
  writeFileSync(join(root, BASELINE), formatBaseline(kept));
  const rest = findings.filter(
    (f) => f.rule === "new-comment" || f.rule === "missing-adr",
  );
  for (const f of rest)
    console.log(`${f.file}:${f.line}: ${f.rule}: ${f.message}`);
  console.log(`comments lint: baseline holds ${kept.length} comment(s)`);
  process.exit(rest.length > 0 ? 1 : 0);
}

if (values.json)
  console.log(JSON.stringify({ ok: findings.length === 0, findings }));
else {
  for (const f of findings)
    console.log(`${f.file}:${f.line}: ${f.rule}: ${f.message}`);
  console.log(
    findings.length === 0
      ? `comments lint: ok (${kept.length} baselined comment(s) left)`
      : `comments lint: ${findings.length} problem(s)`,
  );
}
process.exit(findings.length === 0 ? 0 : 1);
