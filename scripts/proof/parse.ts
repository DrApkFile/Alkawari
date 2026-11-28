export const TX_HASH = /0x[0-9a-fA-F]{64}/g;

export interface ProvenClaim {
  readonly id: string;
  readonly claim: string;
  readonly anchor: string;
}

export interface SourceLine {
  readonly kind: "table" | "list";
  readonly cells: readonly string[];
  readonly hashes: readonly string[];
}

export interface RunSection {
  readonly anchor: string;
  readonly title: string;
  readonly header: readonly string[] | null;
  readonly lines: readonly SourceLine[];
}

export function slug(heading: string): string {
  return heading.trim().toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, "").replace(/\s/g, "-");
}

function cells(row: string): string[] {
  return row.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
}

export function provenLiveClaims(claimsMarkdown: string): ProvenClaim[] {
  return claimsMarkdown.split("\n").flatMap((line) => {
    if (!line.startsWith("| C")) return [];
    const [id, claim, status, evidence] = cells(line);
    if (id === undefined || claim === undefined || status !== "PROVEN (live)" || evidence === undefined) return [];
    const anchors = [...evidence.matchAll(/REALITY_SPIKES\.md#([a-z0-9-]+)/g)].map((match) => match[1] ?? "");
    return anchors.filter((anchor) => anchor !== "").map((anchor) => ({ id, claim, anchor }));
  });
}

function sectionBody(markdown: string, anchor: string): { readonly title: string; readonly body: string[] } | null {
  const lines = markdown.split("\n");
  const start = lines.findIndex((line) => /^#{2,6} /.test(line) && slug(line.replace(/^#+ /, "")) === anchor);
  if (start < 0) return null;
  const startLine = lines[start] ?? "";
  const level = (/^#+/.exec(startLine)?.[0] ?? "").length;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => {
    const hashes = /^#+(?= )/.exec(line)?.[0];
    return hashes !== undefined && hashes.length <= level;
  });
  return { title: startLine.replace(/^#+ /, ""), body: end < 0 ? rest : rest.slice(0, end) };
}

export function runSection(markdown: string, anchor: string): RunSection | null {
  const found = sectionBody(markdown, anchor);
  if (found === null) return null;
  let header: string[] | null = null;
  const lines: SourceLine[] = [];
  for (const line of found.body) {
    if (line.startsWith("|")) {
      const row = cells(line);
      if (row.every((cell) => /^-+$/.test(cell))) continue;
      if (header === null) {
        header = row;
        continue;
      }
      lines.push({ kind: "table", cells: row, hashes: [...line.matchAll(TX_HASH)].map((match) => match[0]) });
    } else if (line.startsWith("- ")) {
      const hashes = [...line.matchAll(TX_HASH)].map((match) => match[0]);
      if (hashes.length > 0) lines.push({ kind: "list", cells: [line.slice(2)], hashes });
    }
  }
  return { anchor, title: found.title, header, lines };
}

export function plainText(markdown: string): string {
  return markdown.replace(/\*\*/g, "").replace(/`/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
}
