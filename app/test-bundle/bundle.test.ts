import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const STATIC = fileURLToPath(new URL("../.next/static/", import.meta.url));
const FORBIDDEN = ["GROQ_API_KEY", "OPENROUTER", "api.groq.com", "gsk_"];

function files(path: string): string[] {
  return statSync(path).isFile() ? [path] : readdirSync(path).flatMap((entry) => files(join(path, entry)));
}

describe("browser bundle (D21; run after next build)", () => {
  it("exists, so this check is not passing on an empty directory", () => {
    expect(existsSync(STATIC)).toBe(true);
    expect(files(STATIC).filter((path) => path.endsWith(".js")).length).toBeGreaterThan(0);
  });

  it.each(FORBIDDEN)("contains no %s in any file the browser downloads", (needle) => {
    const hits = files(STATIC).filter((path) => readFileSync(path, "latin1").includes(needle));
    expect(hits).toEqual([]);
  });
});
