const BLOCK_START = /^\s*(#|!\[|\[!\[|<|\||-{3,}|={3,}|```|~~~|\*{3,}|_{3,}|\[[^\]]*\]:\s)/;
const METADATA = /^(dorahacks\s+)?(track\b|tracks\b|event\b|status\b|reactive omni buildathon\b|built for the reactive omni buildathon\b|live\b|try the live|🚀|submission\b|demo\b|deployed\b)/i;
const LIST_OR_LINK = /^([-*+]\s|\d+[.)]\s|\[)/;
const QUOTE_MARK = /^\s*>\s?/;
const MIN_WORDS = 4;

export type DescriptionSource = "github-about-line" | "readme-intro-paragraph" | "readme-h1-title";

export interface Description {
  readonly text: string;
  readonly source: DescriptionSource;
}

function plain(text: string): string {
  return text.replace(/[*_`>]/g, "").trim();
}

function wordCount(text: string): number {
  return plain(text).split(/\s+/).filter((word) => word.length > 0).length;
}

function introLines(readme: string): string[] {
  const lines = readme.split(/\r?\n/);
  const end = lines.findIndex((line) => /^##\s/.test(line));
  return end === -1 ? lines : lines.slice(0, end);
}

function isFence(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.startsWith("```") || trimmed.startsWith("~~~");
}

function paragraphs(lines: readonly string[]): string[][] {
  const out: string[][] = [];
  let current: string[] = [];
  let fenced = false;
  const flush = (): void => {
    if (current.length > 0) out.push(current);
    current = [];
  };
  for (const line of lines) {
    if (isFence(line)) {
      fenced = !fenced;
      flush();
    } else if (fenced) {
      continue;
    } else if (line.trim() === "" || line.trimStart().startsWith("#")) {
      flush();
    } else {
      current.push(line);
    }
  }
  flush();
  return out;
}

function renderedLines(paragraph: readonly string[]): string[] {
  const quoted = paragraph.every((line) => line.trimStart().startsWith(">"));
  const rendered: string[] = [];
  let current: string[] = [];
  for (const line of paragraph) {
    const hardBreak = line.endsWith("  ") || line.trimEnd().endsWith("\\");
    let text = quoted ? line.replace(QUOTE_MARK, "").trim() : line.trim();
    if (hardBreak && text.endsWith("\\")) text = text.slice(0, -1).trimEnd();
    current.push(text);
    if (hardBreak) {
      rendered.push(current.filter((part) => part !== "").join(" "));
      current = [];
    }
  }
  if (current.length > 0) rendered.push(current.filter((part) => part !== "").join(" "));
  return rendered;
}

function isDescription(line: string): boolean {
  if (line === "" || BLOCK_START.test(line) || LIST_OR_LINK.test(line)) return false;
  if (METADATA.test(plain(line)) || line.endsWith(":")) return false;
  return wordCount(line) >= MIN_WORDS;
}

export function readmeDescription(readme: string): Description | null {
  const lines = introLines(readme);
  for (const paragraph of paragraphs(lines)) {
    const first = paragraph[0];
    if (first === undefined || BLOCK_START.test(first)) continue;
    const found = renderedLines(paragraph).find(isDescription);
    if (found !== undefined) return { text: found, source: "readme-intro-paragraph" };
  }
  const title = lines.find((line) => line.startsWith("# "));
  if (title === undefined) return null;
  const text = title.slice(2).trim();
  return wordCount(text) >= MIN_WORDS ? { text, source: "readme-h1-title" } : null;
}

export function entryDescription(about: string | null, readme: string | null): Description | null {
  const trimmed = about === null ? "" : about.trim();
  if (trimmed !== "") return { text: trimmed, source: "github-about-line" };
  return readme === null ? null : readmeDescription(readme);
}
