import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";

export interface Comment {
  file: string;
  line: number;
  endLine: number;
  text: string;
  body: string;
  ownLine: boolean;
  directive: boolean;
  hash: string;
  ranges: [number, number][];
}

export interface Finding {
  file: string;
  line: number;
  rule: "new-comment" | "moved-comment" | "stale-baseline" | "missing-adr";
  message: string;
}

export interface BaselineEntry {
  file: string;
  hash: string;
  preview: string;
}

export const BASELINE = "scripts/lint-comments/baseline.txt";
export const SKILL = ".agents/skills/delete-comment/SKILL.md";

interface Span {
  start: number;
  end: number;
  kind: "line" | "block";
}

type Lexer = (text: string) => Span[];

const SOURCE_EXCLUDES = [/^pnpm-lock\.yaml$/, /(^|\/)node_modules\//];

function isIdent(ch: string | undefined): boolean {
  return ch !== undefined && /[\p{L}\p{N}_]/u.test(ch);
}

function lineEnd(text: string, from: number): number {
  const at = text.indexOf("\n", from);
  return at === -1 ? text.length : at;
}

function nestedBlockEnd(text: string, from: number): number {
  let depth = 0;
  let i = from;
  while (i < text.length) {
    if (text.startsWith("/*", i)) {
      depth++;
      i += 2;
    } else if (text.startsWith("*/", i)) {
      depth--;
      i += 2;
      if (depth === 0) return i;
    } else i++;
  }
  return text.length;
}

function quotedEnd(text: string, from: number, quote: string): number {
  let i = from + 1;
  while (i < text.length) {
    if (text[i] === "\\") i += 2;
    else if (text[i] === quote) return i + 1;
    else i++;
  }
  return text.length;
}

export const lexRust: Lexer = (text) => {
  const spans: Span[] = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (text.startsWith("//", i)) {
      const end = lineEnd(text, i);
      spans.push({ start: i, end, kind: "line" });
      i = end;
    } else if (text.startsWith("/*", i)) {
      const end = nestedBlockEnd(text, i);
      spans.push({ start: i, end, kind: "block" });
      i = end;
    } else if (ch === '"') {
      i = quotedEnd(text, i, '"');
    } else if (ch === "'") {
      if (text[i + 1] === "\\") i = quotedEnd(text, i, "'");
      else {
        const cp = text.codePointAt(i + 1);
        const width = cp !== undefined && cp > 0xffff ? 2 : 1;
        i += text[i + 1 + width] === "'" ? 2 + width : 1;
      }
    } else if (isIdent(ch)) {
      let j = i;
      while (isIdent(text[j])) j++;
      const word = text.slice(i, j);
      if (
        (word === "r" || word === "br" || word === "cr") &&
        (text[j] === '"' || text[j] === "#")
      ) {
        let hashes = 0;
        while (text[j + hashes] === "#") hashes++;
        if (text[j + hashes] === '"') {
          const close = `"${"#".repeat(hashes)}`;
          const end = text.indexOf(close, j + hashes + 1);
          i = end === -1 ? text.length : end + close.length;
          continue;
        }
      }
      if ((word === "b" || word === "c") && text[j] === '"') {
        i = quotedEnd(text, j, '"');
        continue;
      }
      if (word === "b" && text[j] === "'") {
        i = quotedEnd(text, j, "'");
        continue;
      }
      i = j;
    } else i++;
  }
  return spans;
};

function swiftStringEnd(text: string, from: number): number {
  let hashes = 0;
  while (text[from + hashes] === "#") hashes++;
  const open = from + hashes;
  const multi = text.startsWith('"""', open);
  const close = (multi ? '"""' : '"') + "#".repeat(hashes);
  const escaped = `\\${"#".repeat(hashes)}`;
  let i = open + (multi ? 3 : 1);
  while (i < text.length) {
    if (text.startsWith(escaped, i)) {
      const after = i + escaped.length;
      if (text[after] === "(") {
        let depth = 1;
        let j = after + 1;
        while (j < text.length && depth > 0) {
          if (
            text[j] === '"' ||
            (text[j] === "#" && /^#+"/.test(text.slice(j, j + 8)))
          ) {
            j = swiftStringEnd(text, j);
            continue;
          }
          if (text[j] === "(") depth++;
          else if (text[j] === ")") depth--;
          j++;
        }
        i = j;
      } else i = after + 1;
    } else if (text.startsWith(close, i)) return i + close.length;
    else i++;
  }
  return text.length;
}

export const lexSwift: Lexer = (text) => {
  const spans: Span[] = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (text.startsWith("//", i)) {
      const end = lineEnd(text, i);
      spans.push({ start: i, end, kind: "line" });
      i = end;
    } else if (text.startsWith("/*", i)) {
      const end = nestedBlockEnd(text, i);
      spans.push({ start: i, end, kind: "block" });
      i = end;
    } else if (
      ch === '"' ||
      (ch === "#" && /^#+"/.test(text.slice(i, i + 8)))
    ) {
      i = swiftStringEnd(text, i);
    } else i++;
  }
  return spans;
};

function cLike(lineComments: boolean): Lexer {
  return (text) => {
    const spans: Span[] = [];
    let i = 0;
    while (i < text.length) {
      const ch = text[i];
      if (lineComments && text.startsWith("//", i)) {
        const end = lineEnd(text, i);
        spans.push({ start: i, end, kind: "line" });
        i = end;
      } else if (text.startsWith("/*", i)) {
        const end = text.indexOf("*/", i + 2);
        const stop = end === -1 ? text.length : end + 2;
        spans.push({ start: i, end: stop, kind: "block" });
        i = stop;
      } else if (ch === '"' || ch === "'") i = quotedEnd(text, i, ch);
      else i++;
    }
    return spans;
  };
}

export const lexHtml: Lexer = (text) => {
  const spans: Span[] = [];
  let i = text.indexOf("<!--");
  while (i !== -1) {
    const end = text.indexOf("-->", i + 4);
    const stop = end === -1 ? text.length : end + 3;
    spans.push({ start: i, end: stop, kind: "block" });
    i = text.indexOf("<!--", stop);
  }
  return spans;
};

function shellWordStart(text: string, i: number): boolean {
  return i === 0 || /[\s;|&()]/.test(text.charAt(i - 1));
}

function shellScan(
  text: string,
  from: number,
  spans: Span[],
  untilParen: boolean,
): number {
  let i = from;
  let depth = 0;
  const heredocs: { word: string; strip: boolean }[] = [];
  while (i < text.length) {
    const ch = text[i];
    if (ch === "\n" && heredocs.length > 0) {
      i++;
      for (const doc of heredocs) {
        while (i < text.length) {
          const end = lineEnd(text, i);
          const line = text.slice(i, end);
          i = end + 1;
          if ((doc.strip ? line.replace(/^\t+/, "") : line) === doc.word) break;
        }
      }
      heredocs.length = 0;
      continue;
    }
    if (ch === "\\") i += 2;
    else if (ch === "#" && shellWordStart(text, i)) {
      const end = lineEnd(text, i);
      spans.push({ start: i, end, kind: "line" });
      i = end;
    } else if (ch === "'") {
      const end = text.indexOf("'", i + 1);
      i = end === -1 ? text.length : end + 1;
    } else if (ch === '"') i = shellDouble(text, i, spans);
    else if (ch === "\x60") i = quotedEnd(text, i, "\x60");
    else if (text.startsWith("$(", i)) i = shellScan(text, i + 2, spans, true);
    else if (text.startsWith("<<", i) && text[i + 2] !== "<") {
      const m = /^<<(-?)\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\2/.exec(
        text.slice(i, i + 80),
      );
      if (m) {
        heredocs.push({ word: m[3] ?? "", strip: m[1] === "-" });
        i += m[0].length;
      } else i += 2;
    } else if (untilParen && ch === "(") {
      depth++;
      i++;
    } else if (untilParen && ch === ")") {
      if (depth === 0) return i + 1;
      depth--;
      i++;
    } else i++;
  }
  return i;
}

function shellDouble(text: string, from: number, spans: Span[]): number {
  let i = from + 1;
  while (i < text.length) {
    if (text[i] === "\\") i += 2;
    else if (text[i] === '"') return i + 1;
    else if (text.startsWith("$(", i)) i = shellScan(text, i + 2, spans, true);
    else i++;
  }
  return text.length;
}

export const lexShell: Lexer = (text) => {
  const spans: Span[] = [];
  shellScan(text, 0, spans, false);
  return spans;
};

export const lexYaml: Lexer = (text) => {
  const spans: Span[] = [];
  let offset = 0;
  for (const line of text.split("\n")) {
    let quote: string | null = null;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (quote) {
        if (ch === "\\" && quote === '"') i++;
        else if (ch === quote) quote = null;
      } else if (ch === "#" && (i === 0 || /\s/.test(line.charAt(i - 1)))) {
        spans.push({
          start: offset + i,
          end: offset + line.length,
          kind: "line",
        });
        break;
      } else if (
        (ch === '"' || ch === "'") &&
        (i === 0 || /[\s:[{,(=]/.test(line.charAt(i - 1)))
      )
        quote = ch;
    }
    offset += line.length + 1;
  }
  return spans;
};

export const lexToml: Lexer = (text) => {
  const spans: Span[] = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === "#") {
      const end = lineEnd(text, i);
      spans.push({ start: i, end, kind: "line" });
      i = end;
    } else if (text.startsWith('"""', i) || text.startsWith("'''", i)) {
      const close = text.slice(i, i + 3);
      const end = text.indexOf(close, i + 3);
      i = end === -1 ? text.length : end + 3;
    } else if (ch === '"') i = quotedEnd(text, i, '"');
    else if (ch === "'") {
      const end = text.indexOf("'", i + 1);
      i = end === -1 ? text.length : end + 1;
    } else i++;
  }
  return spans;
};

export const lexNsis: Lexer = (text) => {
  const spans: Span[] = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (
      (ch === ";" || ch === "#") &&
      (i === 0 || /\s/.test(text.charAt(i - 1)))
    ) {
      const end = lineEnd(text, i);
      spans.push({ start: i, end, kind: "line" });
      i = end;
    } else if (text.startsWith("/*", i)) {
      const end = text.indexOf("*/", i + 2);
      const stop = end === -1 ? text.length : end + 2;
      spans.push({ start: i, end: stop, kind: "block" });
      i = stop;
    } else if (ch === '"' || ch === "'" || ch === "\x60") {
      const end = text.indexOf(ch, i + 1);
      i = end === -1 ? text.length : end + 1;
    } else i++;
  }
  return spans;
};

function lexScript(kind: ts.ScriptKind): Lexer {
  return (text) => {
    const source = ts.createSourceFile(
      "x",
      text,
      ts.ScriptTarget.Latest,
      false,
      kind,
    );
    const seen = new Map<number, Span>();
    const jsxText: [number, number][] = [];
    const add = (ranges: ts.CommentRange[] | undefined) => {
      for (const r of ranges ?? []) {
        const kind =
          r.kind === ts.SyntaxKind.SingleLineCommentTrivia ? "line" : "block";
        seen.set(r.pos, { start: r.pos, end: r.end, kind });
      }
    };
    const visit = (node: ts.Node) => {
      if (
        node.kind >= ts.SyntaxKind.FirstJSDocNode &&
        node.kind <= ts.SyntaxKind.LastJSDocNode
      )
        return;
      if (node.kind === ts.SyntaxKind.JsxText)
        jsxText.push([node.pos, node.end]);
      const children = node.getChildren(source);
      if (children.length === 0) {
        add(ts.getLeadingCommentRanges(text, node.pos));
        add(ts.getTrailingCommentRanges(text, node.end));
        return;
      }
      for (const child of children) visit(child);
    };
    visit(source);
    return [...seen.values()]
      .filter((s) => !jsxText.some(([a, b]) => s.start >= a && s.start < b))
      .sort((a, b) => a.start - b.start);
  };
}

const LEXERS: [RegExp, Lexer][] = [
  [/\.rs$/, lexRust],
  [/\.tsx$/, lexScript(ts.ScriptKind.TSX)],
  [/\.(ts|mts|cts)$/, lexScript(ts.ScriptKind.TS)],
  [/\.(js|mjs|cjs)$/, lexScript(ts.ScriptKind.JS)],
  [/\.swift$/, lexSwift],
  [/\.(sh|bash)$/, lexShell],
  [/\.ya?ml$/, lexYaml],
  [/\.toml$/, lexToml],
  [/\.nsh$/, lexNsis],
  [/\.css$/, cLike(false)],
  [/\.json$/, cLike(true)],
  [/\.html$/, lexHtml],
];

export function lexerFor(file: string): Lexer | null {
  if (SOURCE_EXCLUDES.some((re) => re.test(file))) return null;
  return LEXERS.find(([re]) => re.test(file))?.[1] ?? null;
}

const MARKERS = /^\s*(\/\/[/!]?|\/\*[*!]?|\*\/|\*(?!\/)|#!?|;|<!--|-->)/;

function stripMarkers(raw: string): string {
  return raw
    .split("\n")
    .map((l) =>
      l
        .replace(MARKERS, "")
        .replace(/\*\/\s*$|-->\s*$/, "")
        .trim(),
    )
    .join("\n")
    .trim();
}

const LINE_DIRECTIVES = [
  /^biome-ignore(-all|-start|-end)?\b/,
  /^@ts-(expect-error|ignore|nocheck|check)\b/,
  /^(eslint|prettier|shellcheck|yaml-language-server|zizmor)\b/,
  /^swift-tools-version:/,
  /^MARK:/,
  /^@vite-ignore\b/,
  /^[#@]__PURE__/,
  /^<reference\s/,
  /^See docs\/adr\/\d{4}-[a-z0-9-]+\.md\.?$/,
];
const BLOCK_DIRECTIVES = [/^SAFETY:/];
const LICENCE = /\b(SPDX-License-Identifier|Copyright|Licensed under)\b/i;
export const ADR_POINTER = /^See (docs\/adr\/\d{4}-[a-z0-9-]+\.md)\.?$/;

function marker(text: string, span: Span): string {
  return (
    /^(\/\/[/!]?|#|;)/.exec(text.slice(span.start, span.start + 3))?.[0] ?? ""
  );
}

function lineDirective(body: string): boolean {
  return LINE_DIRECTIVES.some((re) => re.test(body));
}

export function hashBody(body: string): string {
  return createHash("sha1")
    .update(body.replace(/\s+/g, " "))
    .digest("hex")
    .slice(0, 12);
}

const SUPPRESSION = /#!?\[(cfg_attr\(.*\b)?(allow|expect)\(/;

function justifiesSuppression(
  text: string,
  first: Span,
  last: Span,
  ownLine: boolean,
): boolean {
  if (!ownLine) {
    const lineStart = text.lastIndexOf("\n", first.start - 1) + 1;
    return SUPPRESSION.test(text.slice(lineStart, first.start));
  }
  const nextStart = text.indexOf("\n", last.end) + 1;
  if (nextStart === 0) return false;
  return (
    SUPPRESSION.test(lineAt(text, nextStart).trim().slice(0, 200)) &&
    lineAt(text, nextStart).trim().startsWith("#")
  );
}

function lineAt(text: string, start: number): string {
  return text.slice(start, lineEnd(text, start));
}

const CLAP_DERIVE =
  /#\[derive\([^)]*\b(Parser|Subcommand|Args|ClapArgs|ValueEnum)\b[^)]*\)\]/g;

function clapItems(text: string, spans: Span[]): [number, number][] {
  const inComment = (pos: number) =>
    spans.some((s) => pos >= s.start && pos < s.end);
  const items: [number, number][] = [];
  for (const m of text.matchAll(CLAP_DERIVE)) {
    if (inComment(m.index)) continue;
    let start = text.lastIndexOf("\n", m.index);
    while (start > 0) {
      const prevStart = text.lastIndexOf("\n", start - 1);
      const prevLine = text.slice(prevStart + 1, start).trim();
      if (!prevLine.startsWith("///") && !prevLine.startsWith("#[")) break;
      start = prevStart;
    }
    let i = m.index + m[0].length;
    let depth = 0;
    for (; i < text.length; i++) {
      if (inComment(i)) continue;
      if (text[i] === '"') {
        i = quotedEnd(text, i, '"') - 1;
        continue;
      }
      if (text[i] === "{") depth++;
      else if (text[i] === "}" && --depth === 0) break;
      else if (text[i] === ";" && depth === 0) break;
    }
    items.push([Math.max(start, 0), i + 1]);
  }
  return items;
}

export function extractComments(file: string, raw: string): Comment[] {
  const lexer = lexerFor(file);
  if (!lexer) return [];
  const text = raw.replace(/\r\n/g, "\n");
  const lineStarts = [0];
  for (let i = 0; i < text.length; i++)
    if (text[i] === "\n") lineStarts.push(i + 1);
  const lineOf = (pos: number) => {
    let lo = 0;
    let hi = lineStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if ((lineStarts[mid] ?? 0) <= pos) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  };
  const isOwnLine = (span: Span) => {
    const start = lineStarts[lineOf(span.start) - 1];
    return text.slice(start, span.start).trim() === "";
  };
  const spans = lexer(text).filter(
    (s) => !(s.start === 0 && text.startsWith("#!")),
  );
  const firstCode = (() => {
    let pos = 0;
    for (const s of spans) {
      if (text.slice(pos, s.start).trim() !== "") return pos;
      pos = s.end;
    }
    return pos;
  })();

  const clap = file.endsWith(".rs") ? clapItems(text, spans) : [];

  interface Group {
    spans: Span[];
    directive: boolean;
    open: boolean;
  }
  const groups: Group[] = [];
  let current: Group | null = null;
  for (const span of spans) {
    const own = isOwnLine(span);
    const body = stripMarkers(text.slice(span.start, span.end));
    const prev = current?.spans[current.spans.length - 1];
    const joins =
      current?.open &&
      prev !== undefined &&
      span.kind === "line" &&
      prev.kind === "line" &&
      own &&
      lineOf(span.start) === lineOf(prev.start) + 1 &&
      marker(text, span) === marker(text, prev) &&
      !lineDirective(body) &&
      !BLOCK_DIRECTIVES.some((re) => re.test(body));
    if (joins && current) {
      current.spans.push(span);
      continue;
    }
    const single = lineDirective(body);
    const block = BLOCK_DIRECTIVES.some((re) => re.test(body));
    current = {
      spans: [span],
      directive: single || block,
      open: own && span.kind === "line" && !single,
    };
    groups.push(current);
  }

  return groups.flatMap((g) => {
    const first = g.spans[0];
    const last = g.spans[g.spans.length - 1];
    if (!first || !last) return [];
    const source = g.spans.map((s) => text.slice(s.start, s.end)).join("\n");
    const body = stripMarkers(source);
    const isDoc = /^\s*(\/\/\/|\/\/!|\/\*\*|\/\*!)/.test(
      text.slice(first.start, first.start + 3),
    );
    const licence = first.start < firstCode && LICENCE.test(body);
    const doctest =
      file.endsWith(".rs") && isDoc && body.includes("\x60\x60\x60");
    const clapHelp =
      isDoc && clap.some(([a, b]) => first.start >= a && first.start < b);
    const actionPin = /\.ya?ml$/.test(file) && /^v\d+(\.\d+)*$/.test(body);
    const safetyDoc = file.endsWith(".rs") && isDoc && /^# Safety$/m.test(body);
    const lintReason =
      file.endsWith(".rs") &&
      justifiesSuppression(text, first, last, isOwnLine(first));
    return {
      file,
      line: lineOf(first.start),
      endLine: lineOf(Math.max(last.end - 1, last.start)),
      text: source,
      body,
      ownLine: isOwnLine(first),
      directive:
        g.directive ||
        licence ||
        doctest ||
        clapHelp ||
        actionPin ||
        safetyDoc ||
        lintReason,
      ranges: g.spans.map((s): [number, number] => [s.start, s.end]),
      hash: hashBody(body),
    };
  });
}

export function listSources(root: string): string[] {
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
    {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    },
  );
  return [...new Set(out.split("\0").filter(Boolean))]
    .filter((f) => lexerFor(f) !== null && existsSync(join(root, f)))
    .sort();
}

export function collect(root: string): Comment[] {
  return listSources(root).flatMap((f) =>
    extractComments(f, readFileSync(join(root, f), "utf8")),
  );
}

export function preview(body: string): string {
  const flat = body.replace(/\s+/g, " ").trim();
  return flat.length > 72 ? `${flat.slice(0, 71)}…` : flat;
}

export function parseBaseline(text: string): BaselineEntry[] {
  return text
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map((l) => {
      const [file, hash, ...rest] = l.split("\t");
      return { file: file ?? "", hash: hash ?? "", preview: rest.join("\t") };
    });
}

export function formatBaseline(entries: BaselineEntry[]): string {
  return (
    entries.map((e) => [e.file, e.hash, e.preview].join("\t")).join("\n") +
    (entries.length ? "\n" : "")
  );
}

export interface Reconciled {
  findings: Finding[];
  kept: BaselineEntry[];
}

export function reconcile(
  root: string,
  comments: Comment[],
  baseline: BaselineEntry[],
): Reconciled {
  const findings: Finding[] = [];
  const pool = new Map<string, number>();
  const key = (file: string, hash: string) => `${file}\t${hash}`;
  for (const e of baseline)
    pool.set(key(e.file, e.hash), (pool.get(key(e.file, e.hash)) ?? 0) + 1);
  const take = (k: string) => {
    const n = pool.get(k) ?? 0;
    if (n === 0) return false;
    pool.set(k, n - 1);
    return true;
  };
  const kept: (BaselineEntry | null)[] = [];
  const unmatched: [number, Comment][] = [];
  for (const c of comments) {
    if (c.directive) {
      const adr = ADR_POINTER.exec(c.body)?.[1];
      if (adr && !existsSync(join(root, adr)))
        findings.push({
          file: c.file,
          line: c.line,
          rule: "missing-adr",
          message: `${adr} does not exist`,
        });
      continue;
    }
    if (take(key(c.file, c.hash)))
      kept.push({ file: c.file, hash: c.hash, preview: preview(c.body) });
    else {
      unmatched.push([kept.length, c]);
      kept.push(null);
    }
  }
  const byHash = new Map<string, string[]>();
  for (const [k, n] of pool)
    for (let i = 0; i < n; i++) {
      const [file = "", hash = ""] = k.split("\t");
      byHash.set(hash, [...(byHash.get(hash) ?? []), file]);
    }
  for (const [slot, c] of unmatched) {
    const from = byHash.get(c.hash);
    if (from && from.length > 0) {
      const old = from.shift() as string;
      pool.set(key(old, c.hash), (pool.get(key(old, c.hash)) ?? 1) - 1);
      kept[slot] = { file: c.file, hash: c.hash, preview: preview(c.body) };
      findings.push({
        file: c.file,
        line: c.line,
        rule: "moved-comment",
        message:
          "baselined comment moved here from " +
          old +
          "; run pnpm fix to update " +
          BASELINE,
      });
    } else {
      findings.push({
        file: c.file,
        line: c.line,
        rule: "new-comment",
        message:
          'new comment. This repository takes no new comments: make the code say it, move a decision to docs/adr/ (leaving at most "See docs/adr/NNNN-title.md"), or file an issue for a workaround. See ' +
          SKILL,
      });
    }
  }
  for (const [k, n] of pool)
    for (let i = 0; i < n; i++) {
      const [file, hash] = k.split("\t");
      findings.push({
        file: BASELINE,
        line: 0,
        rule: "stale-baseline",
        message:
          "the baselined comment " +
          hash +
          " in " +
          file +
          " is gone; run pnpm fix to shrink the baseline",
      });
    }
  findings.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
  return { findings, kept: kept.filter((e): e is BaselineEntry => e !== null) };
}

export interface Counts {
  files: number;
  comments: number;
  commentLines: number;
  directiveLines: number;
  removableLines: number;
}

export function count(root: string, comments: Comment[]): Counts {
  const byFile = new Map<string, Comment[]>();
  for (const c of comments)
    byFile.set(c.file, [...(byFile.get(c.file) ?? []), c]);
  let commentLines = 0;
  let directiveLines = 0;
  let removableLines = 0;
  for (const [file, list] of byFile) {
    const text = readFileSync(join(root, file), "utf8").replace(/\r\n/g, "\n");
    const owner = new Int8Array(text.length);
    for (const c of list)
      for (const [a, b] of c.ranges) owner.fill(c.directive ? 2 : 1, a, b);
    let pos = 0;
    for (const line of text.split("\n")) {
      let code = false;
      let plain = false;
      let directive = false;
      for (let i = 0; i < line.length; i++) {
        const o = owner[pos + i];
        if (o === 1) plain = true;
        else if (o === 2) directive = true;
        else if (!/\s/.test(line.charAt(i))) code = true;
      }
      if (plain || directive) commentLines++;
      if (directive) directiveLines++;
      if (plain && !code && !directive) removableLines++;
      pos += line.length + 1;
    }
  }
  return {
    files: byFile.size,
    comments: comments.length,
    commentLines,
    directiveLines,
    removableLines,
  };
}
