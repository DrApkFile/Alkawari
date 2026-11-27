import { setTimeout as delay } from "node:timers/promises";
import { performance } from "node:perf_hooks";
import { fileRecorder } from "./record.ts";
import type { PlannerDeps } from "./planner.ts";

export function nodePlannerDeps(recordDirectory: string, secret: string): PlannerDeps {
  return {
    fetch: (url, init) => fetch(url, init),
    sleep: async (ms) => {
      await delay(ms);
    },
    elapsedMs: () => performance.now(),
    wallClock: () => new Date(),
    recorder: fileRecorder(recordDirectory, secret),
  };
}
