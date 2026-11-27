import { readPlannerConfig, type PlannerConfig } from "@alkawari/planner";
import { APP_ENV_FILE } from "./paths.ts";

export function loadPlannerConfig(): PlannerConfig {
  process.loadEnvFile(APP_ENV_FILE);
  const result = readPlannerConfig(process.env);
  if (!result.ok) throw new Error(`${result.missing} is not set in app/.env.local; the planner will not run`);
  return result.config;
}
