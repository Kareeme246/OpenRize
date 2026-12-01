import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import {
  collect,
  count,
  extractComments,
  formatBaseline,
  parseBaseline,
  reconcile,
} from "./lint.ts";

const made: string[] = [];
after(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true });
});

function bodies(file: string, source: string, directive = false): string[] {
  return extractComments(file, source)
    .filter((c) => c.directive === directive)
    .map((c) => c.body);
}

function repo(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "lint-comments-"));
  made.push(root);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  execFileSync("git", ["init", "-q"], { cwd: root });
  return root;
}

test("rust: strings, raw strings, chars and lifetimes hide nothing", () => {
  const source = [
    'let a = "// not a comment";',
    'let b = r#"/* nor "this" */"#;',
    "let c = '\"'; let d: &'static str = \"x\";",
    "let e = b'/';",
    "fn f<'a>(x: &'a str) {} // trailing",
    "/* outer /* nested */ still outer */",
  ].join("\n");
  assert.deepEqual(bodies("x.rs", source), [
    "trailing",
    "outer /* nested */ still outer",
  ]);
});

test("rust: consecutive line comments group, doc and plain do not mix", () => {
  const source = "/// doc one\n/// doc two\n// plain\nfn x() {}\n";
  assert.deepEqual(bodies("x.rs", source), ["doc one\ndoc two", "plain"]);
});

test("typescript: template literals, regexes and JSX text are not comments", () => {
  const source = [
    "const a = `// $" + "{1} /* no */`;",
    "const b = /\\/\\/ not/;",
    'export const C = () => <a href="//x">// text {/* jsx */}</a>;',
    "// real",
  ].join("\n");
  assert.deepEqual(bodies("x.tsx", source), ["jsx", "real"]);
});

test("shell: quotes, heredocs and parameter expansions are not comments", () => {
  const source = [
    "#!/usr/bin/env bash",
    "echo \"# no\" '# no' $# $" + "{#arr[@]}",
    "cat <<'EOF'",
    "# inside a heredoc",
    "EOF",
    "x=1 # trailing",
  ].join("\n");
  assert.deepEqual(bodies("x.sh", source), ["trailing"]);
});

test("yaml and toml comments, and Action version pins are directives", () => {
  assert.deepEqual(
    bodies("a.yml", "name: 'a # b'\n# real\n- uses: x@abc # v1.2.3\n"),
    ["real"],
  );
  assert.deepEqual(
    bodies("a.yml", "- uses: x@abc # v1.2.3\n# v4.0.0\n", true),
    ["v1.2.3", "v4.0.0"],
  );
  assert.deepEqual(
    bodies("a.toml", 'a = "# no"\nb = """\n# no\n"""\n# yes\n'),
    ["yes"],
  );
});

test("directives pass and everything else is a comment", () => {
  const ts = [
    "// biome-ignore lint/a11y/noAutofocus: opens to type",
    "// @ts-expect-error untyped",
    '/// <reference types="vite/client" />',
    "// See docs/adr/0001-no-code-comments.md",
    "// See docs/adr/0001-no-code-comments.md and also this",
  ].join("\nconst x = 1;\n");
  assert.deepEqual(bodies("a.ts", ts), [
    "See docs/adr/0001-no-code-comments.md and also this",
  ]);
  const rs = [
    "// SAFETY: the pointer is live",
    "// and stays live.",
    "unsafe { f() };",
    "/// Reads it.",
    "/// # Safety",
    "/// The handle must be open.",
    "unsafe fn g() {}",
    "#[allow(dead_code)] // only tests read it",
    "struct S;",
    "// the readings exist only on macOS",
    '#![cfg_attr(not(target_os = "macos"), allow(dead_code))]',
    "// an ordinary comment",
    "fn h() {}",
  ].join("\n");
  assert.deepEqual(bodies("a.rs", rs), ["an ordinary comment"]);
});

test("clap doc comments are help text, so they are directives", () => {
  const source = [
    "#[derive(Parser)]",
    '#[command(after_help = "a; b {")]',
    "struct Args {",
    "    /// Print JSON",
    "    json: bool,",
    "}",
    "/// Not help",
    "fn main() {}",
  ].join("\n");
  assert.deepEqual(bodies("main.rs", source), ["Not help"]);
});

test("a licence header is a directive, a later copyright mention is not", () => {
  const source =
    "// Copyright 2026 Someone\n// Licensed under MIT\n\nfn a() {}\n// Copyright notes\n";
  assert.deepEqual(bodies("a.rs", source), ["Copyright notes"]);
});

test("the ratchet: new comments fail, moved ones are re-keyed, gone ones shrink the baseline", () => {
  const root = repo({
    "a.ts": "// kept\nconst a = 1;\n// new\n",
    "b.ts": "// moved\n",
  });
  const baseline = parseBaseline(
    formatBaseline([
      ...extractComments("a.ts", "// kept\n").map((c) => ({
        file: "a.ts",
        hash: c.hash,
        preview: "kept",
      })),
      ...extractComments("c.ts", "// moved\n").map((c) => ({
        file: "c.ts",
        hash: c.hash,
        preview: "moved",
      })),
      ...extractComments("a.ts", "// gone\n").map((c) => ({
        file: "a.ts",
        hash: c.hash,
        preview: "gone",
      })),
    ]),
  );
  const { findings, kept } = reconcile(root, collect(root), baseline);
  assert.deepEqual(
    findings.map((f) => [f.rule, f.file]),
    [
      ["new-comment", "a.ts"],
      ["moved-comment", "b.ts"],
      ["stale-baseline", "scripts/lint-comments/baseline.txt"],
    ],
  );
  assert.deepEqual(
    kept.map((e) => [e.file, e.preview]),
    [
      ["a.ts", "kept"],
      ["b.ts", "moved"],
    ],
  );
});

test("an ADR pointer must name a file that exists", () => {
  const root = repo({
    "a.ts": "// See docs/adr/0009-missing.md\nconst a = 1;\n",
  });
  const { findings } = reconcile(root, collect(root), []);
  assert.deepEqual(
    findings.map((f) => f.rule),
    ["missing-adr"],
  );
});

test("count separates removable comment-only lines from code with trailing comments", () => {
  const root = repo({
    "a.rs":
      "// one\n// two\nlet a = 1; // trailing\n// SAFETY: fine\nunsafe {}\n",
  });
  assert.deepEqual(count(root, collect(root)), {
    files: 1,
    comments: 3,
    commentLines: 4,
    directiveLines: 1,
    removableLines: 2,
  });
});
