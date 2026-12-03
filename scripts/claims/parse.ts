export interface ClaimRow {
  readonly id: string;
  readonly claim: string;
  readonly status: string;
  readonly evidence: string;
  readonly rowText: string;
}

export interface AllowedPhrase {
  readonly phrase: string;
  readonly why: string;
}

const CLAIM_ID = /\bC\d+\b/g;
const NUMBER = /\d+(?:[.,]\d+)*/g;
const HEX = /0x[0-9a-fA-F]+(?:…[0-9a-fA-F]+)?/g;
const LABEL_ID = /\b[A-Za-z]+\d+[A-Za-z]*\b/g;
const STANDARD_ID = /\b[A-Z]{2,}-\d+\b/g;
const URL = /https?:\/\/\S+/g;
const LINK = /\[([^\]]*)\]\([^)]*\)/g;
const INLINE_CODE = /`([^`]*)`/g;
const LIST_MARKER = /^\s*(?:[-*]|\d+\.)\s+/;

function cells(row: string): string[] {
  return row.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
}

export function parseClaims(markdown: string): Map<string, ClaimRow> {
  const rows = new Map<string, ClaimRow>();
  for (const line of markdown.split("\n")) {
    if (!/^\| C\d+ \|/.test(line)) continue;
    const [id, claim, status, evidence] = cells(line);
    if (id === undefined || claim === undefined || status === undefined || evidence === undefined) continue;
    rows.set(id, { id, claim, status, evidence, rowText: line });
  }
  return rows;
}

export function isProven(row: ClaimRow): boolean {
  return /^\*{0,2}PROVEN\b/.test(row.status);
}

export function evidenceTargets(evidence: string): string[] {
  const targets = [...evidence.matchAll(/\]\(([^)\s]+)\)/g)].map((match) => match[1] ?? "");
  for (const span of evidence.matchAll(INLINE_CODE)) {
    for (const token of (span[1] ?? "").split(/[\s'"=]+/)) {
      if (/^[\w.-]+(?:\/[\w.-]+)+$/.test(token) && /\.[a-z]+$/.test(token)) targets.push(token);
    }
  }
  return targets.filter((target) => target !== "" && !/^https?:/.test(target));
}

export function proseUnits(markdown: string): string[] {
  const units: string[] = [];
  let current: string[] = [];
  let fenced = false;
  const flush = () => {
    if (current.length > 0) units.push(current.join(" "));
    current = [];
  };
  for (const line of markdown.split("\n")) {
    if (line.trimStart().startsWith("```")) {
      flush();
      fenced = !fenced;
      continue;
    }
    if (fenced) continue;
    if (line.trim() === "") flush();
    else if (line.startsWith("|") || line.startsWith("#")) {
      flush();
      units.push(line);
    } else if (LIST_MARKER.test(line)) {
      flush();
      current.push(line.replace(LIST_MARKER, ""));
    } else current.push(line.trim());
  }
  flush();
  return units;
}

export function claimRefs(text: string): string[] {
  return [...new Set(text.match(CLAIM_ID) ?? [])];
}

function stripHex(text: string): string {
  return text.replace(HEX, " ");
}

export function numbersIn(text: string, allowed: readonly AllowedPhrase[]): string[] {
  let rest = text.replace(INLINE_CODE, (_, code: string) => (/^\d/.test(code) ? code : " "));
  rest = rest.replace(LINK, (_, label: string) => label).replace(URL, " ");
  rest = stripHex(rest).replace(STANDARD_ID, " ").replace(LABEL_ID, " ");
  for (const entry of allowed) rest = rest.split(entry.phrase).join(" ");
  return (rest.match(NUMBER) ?? []).map(normalise);
}

function normalise(token: string): string {
  return token.replace(/(\d),(?=\d{3}\b)/g, "$1");
}

export function numbersInRow(row: ClaimRow): Set<string> {
  return new Set((stripHex(row.rowText).match(NUMBER) ?? []).map(normalise));
}

export function checkUnit(unit: string, claims: ReadonlyMap<string, ClaimRow>, allowed: readonly AllowedPhrase[]): string[] {
  const problems: string[] = [];
  const refs = claimRefs(unit);
  for (const ref of refs) {
    const row = claims.get(ref);
    if (row === undefined) problems.push(`cites ${ref}, which is not in CLAIMS.md`);
    else if (!isProven(row)) problems.push(`cites ${ref}, which is ${row.status}, not PROVEN`);
  }
  const numbers = numbersIn(unit, allowed);
  if (numbers.length === 0) return problems;
  if (refs.length === 0) return [...problems, `has numbers (${numbers.join(", ")}) but cites no claim`];
  const known = new Set(
    refs.flatMap((ref) => {
      const row = claims.get(ref);
      return row === undefined ? [] : [...numbersInRow(row)];
    }),
  );
  const missing = numbers.filter((number) => !known.has(number));
  if (missing.length > 0) problems.push(`has numbers not found in ${refs.join(", ")}: ${[...new Set(missing)].join(", ")}`);
  return problems;
}

export function jsxText(source: string): string[] {
  return [...source.matchAll(/>([^<>]+)</g)]
    .flatMap((match) => (match[1] ?? "").split(/\{[^{}]*\}/))
    .map((text) => text.trim())
    .filter((text) => text !== "" && !/^[)}\];,]+$/.test(text));
}
