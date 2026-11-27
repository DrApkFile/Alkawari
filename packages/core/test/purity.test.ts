import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = fileURLToPath(new URL("../src/", import.meta.url));
const FORBIDDEN = [/\bfetch\s*\(/, /Date\.now/, /new Date\b/, /\bprocess\./, /Math\.random/, /from "node:/, /createPublicClient/, /http\(/];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? sourceFiles(join(dir, entry.name)) : entry.name.endsWith(".ts") ? [join(dir, entry.name)] : [],
  );
}

describe("packages/core is pure", () => {
  it.each(sourceFiles(SRC).map((file) => [file.slice(SRC.length), file]))(
    "%s makes no network, clock, randomness or Node calls",
    (_name, file) => {
      const text = readFileSync(file, "utf8");
      for (const pattern of FORBIDDEN) expect(text).not.toMatch(pattern);
    },
  );
});
