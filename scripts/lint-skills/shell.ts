export interface Token {
  text: string;
  kind: "word" | "quoted" | "op";
}

export function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let current = "";
  let has = false;
  let quoted = false;
  const flush = () => {
    if (has) tokens.push({ text: current, kind: quoted ? "quoted" : "word" });
    current = "";
    has = false;
    quoted = false;
  };
  for (let i = 0; i < source.length; i++) {
    const ch = source.charAt(i);
    if (ch === " " || ch === "\t") {
      flush();
    } else if (ch === "#" && !has) {
      break;
    } else if (ch === "\\") {
      if (i + 1 < source.length) {
        current += source[++i];
        has = true;
      }
    } else if (ch === '"' || ch === "'") {
      has = true;
      quoted = true;
      i++;
      while (i < source.length && source[i] !== ch) {
        if (ch === '"' && source[i] === "\\" && i + 1 < source.length) i++;
        current += source[i++];
      }
    } else if ("|&;<>()`".includes(ch)) {
      if (ch === "(" && current.endsWith("$")) current = current.slice(0, -1);
      flush();
      tokens.push({ text: ch, kind: "op" });
    } else {
      current += ch;
      has = true;
    }
  }
  flush();
  return tokens;
}

const COMMAND_PREFIXES = new Set([
  "then",
  "do",
  "else",
  "exec",
  "time",
  "sudo",
  "command",
  "$",
]);

export function atCommandPosition(tokens: Token[], i: number): boolean {
  if (i === 0) return true;
  const prev = tokens[i - 1];
  if (!prev || prev.kind === "op") return true;
  if (prev.kind !== "word") return false;
  return (
    /^[A-Za-z_][A-Za-z0-9_]*=/.test(prev.text) ||
    COMMAND_PREFIXES.has(prev.text)
  );
}
