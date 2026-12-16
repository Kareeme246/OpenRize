import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { design, PLUGIN, parseReport } from "./design.ts";
import { fileSize, lineCount, MAX_LINES } from "./file-size.ts";
import { formatBaseline, parseBaseline, reconcile, shrink } from "./ratchet.ts";
import { countSuppressions } from "./suppressions.ts";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CLI = join(REPO, "scripts", "lint-ratchet", "cli.ts");

const made: string[] = [];
after(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true });
});

function repo(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "lint-ratchet-"));
  made.push(root);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  execFileSync("git", ["init", "-q"], { cwd: root });
  return root;
}

function cli(root: string, ...args: string[]) {
  const run = spawnSync(process.execPath, [CLI, ...args, "--root", root], {
    encoding: "utf8",
  });
  return { status: run.status, out: run.stdout + run.stderr };
}

const sample = { name: "sample", unit: "finding(s)", fix: "Fix it." };

test("a baseline round-trips sorted and drops zero counts", () => {
  const counts = new Map([
    ["b.ts", 2],
    ["a.ts", 1],
    ["c.ts", 0],
  ]);
  const text = formatBaseline(counts);
  assert.equal(text, "a.ts\t1\nb.ts\t2\n");
  assert.deepEqual(
    [...parseBaseline(text)],
    [
      ["a.ts", 1],
      ["b.ts", 2],
    ],
  );
});

test("a malformed baseline line is refused", () => {
  assert.throws(() => parseBaseline("a.ts 1\n"), /line 1/);
  assert.throws(() => parseBaseline("a.ts\t0\n"), /line 1/);
  assert.throws(() => parseBaseline("a.ts\t1\textra\n"), /line 1/);
});

test("a count above its baseline fails, and so does a file with no entry", () => {
  const findings = reconcile(
    sample,
    new Map([
      ["a.ts", 3],
      ["new.ts", 1],
    ]),
    new Map([["a.ts", 2]]),
  );
  assert.deepEqual(
    findings.map((f) => [f.file, f.rule]),
    [
      ["a.ts", "over-baseline"],
      ["new.ts", "over-baseline"],
    ],
  );
});

test("an entry above the current count is stale, including a file that is clean or gone", () => {
  const findings = reconcile(
    sample,
    new Map([["a.ts", 1]]),
    new Map([
      ["a.ts", 2],
      ["gone.ts", 4],
    ]),
  );
  assert.deepEqual(
    findings.map((f) => [f.file, f.rule]),
    [
      ["a.ts", "stale-baseline"],
      ["gone.ts", "stale-baseline"],
    ],
  );
  assert.match(findings[0]?.message ?? "", /--write-baseline/);
});

test("matching counts pass", () => {
  assert.deepEqual(
    reconcile(sample, new Map([["a.ts", 2]]), new Map([["a.ts", 2]])),
    [],
  );
});

test("shrink lowers entries to the current count and never raises or adds one", () => {
  const kept = shrink(
    new Map([
      ["a.ts", 1],
      ["b.ts", 9],
      ["new.ts", 5],
    ]),
    new Map([
      ["a.ts", 3],
      ["b.ts", 2],
      ["gone.ts", 1],
    ]),
  );
  assert.deepEqual(
    [...kept],
    [
      ["a.ts", 1],
      ["b.ts", 2],
    ],
  );
});

test("a floor ignores counts at or under it, and a baselined file must match exactly", () => {
  const checker = { ...sample, floor: MAX_LINES };
  assert.deepEqual(
    reconcile(checker, new Map([["small.rs", MAX_LINES]]), new Map()),
    [],
  );
  const grown = reconcile(
    checker,
    new Map([["big.rs", 1301]]),
    new Map([["big.rs", 1300]]),
  );
  assert.deepEqual(
    grown.map((f) => f.rule),
    ["over-baseline"],
  );
  const shrunk = reconcile(
    checker,
    new Map([["big.rs", 1000]]),
    new Map([["big.rs", 1300]]),
  );
  assert.deepEqual(
    shrunk.map((f) => f.rule),
    ["stale-baseline"],
  );
  assert.match(shrunk[0]?.message ?? "", /^1000 /);
});

test("suppressions count directives in comments, never in strings", () => {
  const ts = [
    "// biome-ignore lint/a11y/noAutofocus: focus the field",
    'const s = "// biome-ignore lint/x: not a comment";',
    "/* @ts-expect-error untyped */",
    "// eslint-disable-next-line no-console",
    "// a biome-ignore mentioned in prose",
  ].join("\n");
  assert.equal(countSuppressions("a.ts", ts), 3);
  assert.equal(
    countSuppressions("a.tsx", "<div>{/* biome-ignore lint/x: y */}</div>"),
    1,
  );
});

test("suppressions count Rust allow and expect attributes outside comments", () => {
  const rs = [
    "#![allow(dead_code)]",
    "#[allow(clippy::too_many_arguments)]",
    "#[expect(unused)]",
    "#[cfg_attr(not(test), allow(dead_code))]",
    '#[cfg_attr(windows, path = "x.rs")]',
    "// #[allow(dead_code)] in a comment",
    "pub struct Lock(#[allow(dead_code)] pub File);",
  ].join("\n");
  assert.equal(countSuppressions("a.rs", rs), 5);
});

test("suppressions count shell, YAML and lint-tool directives", () => {
  assert.equal(
    countSuppressions("a.sh", "# shellcheck disable=SC1090\nsource x\n"),
    1,
  );
  assert.equal(
    countSuppressions("a.yml", "uses: x # zizmor: ignore[self-repository]\n"),
    1,
  );
  assert.equal(countSuppressions("a.sh", "# a plain note\n"), 0);
});

test("line counts follow wc -l and count a last line without a newline", () => {
  assert.equal(lineCount(""), 0);
  assert.equal(lineCount("a\nb\n"), 2);
  assert.equal(lineCount("a\nb"), 2);
});

test("the design report counts plugin warnings per file and refuses a failing plugin", () => {
  const report = [
    "::warning title=plugin,file=src/a.tsx,line=1,endLine=1,col=1,endColumn=9::raw-design-value: a raw colour.",
    "::warning title=plugin,file=src/a.tsx,line=2,endLine=2,col=1,endColumn=9::raw-design-value: an inline style.",
    "::warning title=plugin,file=src/b.ts,line=3,endLine=3,col=1,endColumn=9::raw-design-value: a Tailwind arbitrary value.",
    "::error title=lint/suspicious/noDebugger,file=src/c.ts,line=1,endLine=1,col=1,endColumn=9::other rule",
  ].join("\n");
  assert.deepEqual(
    [...parseReport(report)],
    [
      ["src/a.tsx", 2],
      ["src/b.ts", 1],
    ],
  );
  assert.throws(
    () =>
      parseReport(
        "::notice title=plugin,file=src/a.tsx,line=1,endLine=1,col=2,endColumn=2::no-raw-design-values errored: bad regex",
      ),
    /plugin failed/,
  );
});

test("the design report reads Windows paths and line endings", () => {
  const report = [
    "::warning title=plugin,file=src\\a.tsx,line=1,endLine=1,col=1,endColumn=9::raw-design-value: a raw colour.",
    "::warning title=plugin,file=src\\a.tsx,line=2,endLine=2,col=1,endColumn=9::raw-design-value: an inline style.",
    "",
  ].join("\r\n");
  assert.deepEqual([...parseReport(report)], [["src/a.tsx", 2]]);
});

test("the design plugin flags raw colours, arbitrary values and inline styles in src only", () => {
  const root = repo({
    "biome.json": JSON.stringify({
      plugins: [
        {
          path: `./${PLUGIN}`,
          includes: ["**/src/**/*.ts", "**/src/**/*.tsx"],
        },
      ],
    }),
    "src/a.tsx": [
      "export const A = () => (",
      '  <div className="text-[13px] p-2" style={{ width: 1 }}>',
      '    <span className="text-fg-muted">{"#c42b1c"}</span>',
      "  </div>",
      ");",
      "export const shade = `rgba(0, 0, 0, 0.5)`;",
      'export const token = "var(--accent)";',
      "",
    ].join("\n"),
    "tests/b.ts": 'export const c = "#fff";\n',
  });
  mkdirSync(join(root, ".grit"));
  copyFileSync(join(REPO, PLUGIN), join(root, PLUGIN));
  symlinkSync(join(REPO, "node_modules"), join(root, "node_modules"));
  assert.deepEqual([...design.measure(root).counts], [["src/a.tsx", 4]]);
});

test("the CLI fails a new suppression and a stale entry, and --write-baseline and --shrink record them", () => {
  const root = repo({
    "a.ts": "// biome-ignore lint/x: y\nexport const a = 1;\n",
  });
  const fail = cli(root, "suppressions");
  assert.equal(fail.status, 1);
  assert.match(fail.out, /a\.ts: over-baseline/);

  assert.equal(cli(root, "suppressions", "--write-baseline").status, 0);
  const baseline = join(root, "scripts/lint-suppressions/baseline.txt");
  assert.equal(readFileSync(baseline, "utf8"), "a.ts\t1\n");
  assert.equal(cli(root, "suppressions").status, 0);

  writeFileSync(join(root, "a.ts"), "export const a = 1;\n");
  const stale = cli(root, "suppressions");
  assert.equal(stale.status, 1);
  assert.match(stale.out, /a\.ts: stale-baseline/);
  assert.equal(cli(root, "suppressions", "--shrink").status, 0);
  assert.equal(readFileSync(baseline, "utf8"), "");
});

test("the file-size checker warns past the warning size and fails past the cap", () => {
  const root = repo({
    "big.rs": "x\n".repeat(MAX_LINES + 1),
    "mid.ts": "x\n".repeat(901),
    "small.go": "x\n",
  });
  const run = cli(root, "file-size");
  assert.equal(run.status, 1);
  assert.match(run.out, /warning: mid\.ts: 901 lines/);
  assert.match(run.out, /big\.rs: over-baseline: 1201 lines/);
  assert.deepEqual(fileSize.measure(root).warnings.length, 1);
});

test("bad usage exits 2", () => {
  assert.equal(cli(REPO).status, 2);
  assert.equal(cli(REPO, "nope").status, 2);
});
