import { readFileSync } from "node:fs";
import { z } from "zod";
import { OUT, events, state, write } from "./context.ts";
import { collect } from "./observe.ts";

const hex = z.string().regex(/^0x[0-9a-fA-F]{64}$/);
export async function awaitOrigin(index: number) {
  const origin = z.strictObject({ hash: hex, blockNumber: z.string(), logIndex: z.number().int(), triggerKey: hex, from: z.string(), to: z.string(), amount: z.string() }).parse(JSON.parse(readFileSync(`${OUT}/origin-${index}.json`, "utf8")));
  const stages = index === 1 ? ["base", "priority"] : index === 2 ? ["priority"] : index === 5 ? ["shared"] : ["priority", "shared"];
  const deadline = Date.now() + 180_000;
  for (;;) {
    await collect();
    const rows = events().filter((event) => event.args["triggerKey"] === origin.triggerKey);
    const found = stages.every((stage) => {
      const plan = state().plans[stage];
      if (plan === undefined) throw new Error("Expected proof plan missing");
      return rows.some((event) => event.chainId === plan.chainId && (event.args["ruleId"] === plan.id || event.args["planId"] === plan.id) && (event.eventName === "RuleExecuted" || event.eventName === "GoalRunRefused"));
    });
    if (found) {
      const report = { classification: "real origin-to-reaction-to-callback event correlation", origin, matched: rows, expectedStages: stages, passed: true };
      write(`loop-${index}`, report);
      console.log(JSON.stringify({ origin: index, outcomes: rows.filter((row) => row.eventName === "RuleExecuted" || row.eventName === "GoalRunRefused").map((row) => ({ chainId: row.chainId, event: row.eventName, args: row.args, hash: row.hash })) })); return;
    }
    if (Date.now() > deadline) { write(`loop-${index}-incomplete`, { origin, rows, expectedStages: stages, passed: false }); throw new Error("The real callback outcomes were not observed; do not repeat the payment"); }
    await new Promise((resolve) => setTimeout(resolve, 3_000));
  }
}
