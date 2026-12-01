import type { Address, Hex } from "viem";
import { simulateCalls } from "viem/actions";
import { publicClient } from "../clients.ts";
import { NOTHING_SENT, revertResult, type CallTx, type StepResult } from "../preflight.ts";

export type SequenceStepName = "cancel" | "approve" | "create";

export interface SequenceStep {
  readonly name: SequenceStepName;
  readonly tx: CallTx;
}

export interface SimulatedCall {
  readonly ok: boolean;
  readonly data: Hex | null;
}

export interface SequenceClient {
  readonly latestBlock: () => Promise<{ readonly number: bigint; readonly timestamp: bigint }>;
  readonly simulate: (calls: readonly CallTx[], account: Address, blockNumber: bigint) => Promise<readonly SimulatedCall[]>;
}

export interface SequenceReport {
  readonly blockNumber: bigint | null;
  readonly blockTimestamp: bigint | null;
  readonly steps: readonly { readonly name: SequenceStepName; readonly result: StepResult }[];
}

const AFTER_FAILURE: StepResult = { kind: "unchecked", message: `Not checked: an earlier step would revert. ${NOTHING_SENT}` };

export async function runSequencePreflight(client: SequenceClient, account: Address, steps: readonly SequenceStep[]): Promise<SequenceReport> {
  const unchecked = (message: string): SequenceReport => ({
    blockNumber: null,
    blockTimestamp: null,
    steps: steps.map((step) => ({ name: step.name, result: { kind: "unchecked", message: `${message} ${NOTHING_SENT}` } })),
  });
  let block: { readonly number: bigint; readonly timestamp: bigint };
  try {
    block = await client.latestBlock();
  } catch {
    return unchecked("Could not read the latest block, so nothing was checked.");
  }
  let results: readonly SimulatedCall[];
  try {
    results = await client.simulate(steps.map((step) => step.tx), account, block.number);
  } catch {
    return { ...unchecked("Could not simulate the steps in order on this network, so nothing was checked."), blockNumber: block.number, blockTimestamp: block.timestamp };
  }
  let failed = false;
  const checked = steps.map((step, index) => {
    const outcome = results[index];
    let result: StepResult;
    if (failed) result = AFTER_FAILURE;
    else if (outcome === undefined) result = { kind: "unchecked", message: `The network returned no result for this step. ${NOTHING_SENT}` };
    else result = outcome.ok ? { kind: "passes" } : revertResult(outcome.data);
    if (result.kind !== "passes") failed = true;
    return { name: step.name, result };
  });
  return { blockNumber: block.number, blockTimestamp: block.timestamp, steps: checked };
}

export function sequencePasses(report: SequenceReport): boolean {
  return report.steps.length > 0 && report.steps.every((step) => step.result.kind === "passes");
}

export function liveSequenceClient(chainId: number): SequenceClient {
  const client = publicClient(chainId);
  return {
    latestBlock: async () => {
      const block = await client.getBlock({ blockTag: "latest" });
      return { number: block.number, timestamp: block.timestamp };
    },
    simulate: async (calls, account, blockNumber) => {
      const { results } = await simulateCalls(client, { account, blockNumber, calls: calls.map((call) => ({ to: call.to, data: call.data })) });
      return results.map((result) => ({ ok: result.status === "success", data: result.data.length > 2 ? result.data : null }));
    },
  };
}
