import { fileURLToPath } from "node:url";

export const REPO_ROOT = fileURLToPath(new URL("../../", import.meta.url));
export const APP_ENV_FILE = `${REPO_ROOT}app/.env.local`;
export const CONTRACTS_ENV_FILE = `${REPO_ROOT}contracts/.env`;
export const PLANNER_CALLS_DIR = `${REPO_ROOT}evidence/planner-calls`;
export const BENCHMARK_DIR = `${REPO_ROOT}evidence/benchmark`;
export const DEV_SET_FILE = `${REPO_ROOT}eval/sets/dev.json`;
export const DEV_EVIDENCE_DIR = `${REPO_ROOT}evidence/dev`;
export const DEV_CHANGE_SET_FILE = `${REPO_ROOT}eval/sets/dev-change.json`;
