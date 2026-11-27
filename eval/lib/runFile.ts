import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BENCHMARK_DIR, REPO_ROOT } from "./paths.ts";

export interface GitState {
  readonly commit: string;
  readonly dirty: boolean;
}

export function gitState(): GitState {
  const commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: REPO_ROOT, encoding: "utf8" }).trim();
  const status = execFileSync("git", ["status", "--porcelain", "--", "packages", "eval", "contracts/src"], { cwd: REPO_ROOT, encoding: "utf8" });
  return { commit, dirty: status.trim().length > 0 };
}

export function writeRunFile(runId: string, value: unknown): string {
  mkdirSync(BENCHMARK_DIR, { recursive: true });
  const path = join(BENCHMARK_DIR, `run-${runId}.json`);
  const text = JSON.stringify(value, (_key, item: unknown) => (typeof item === "bigint" ? item.toString() : item), 2);
  writeFileSync(path, `${text}\n`, { flag: "wx" });
  return path;
}
