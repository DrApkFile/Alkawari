import { spawn, type ChildProcess } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { createPublicClient, http } from "viem";
import { baseSepolia } from "viem/chains";
import { CONTRACTS_ENV_FILE } from "./paths.ts";

const ANVIL_PORT = 8_647;
const READY_POLL_MS = 250;
const READY_ATTEMPTS = 120;

export interface Fork {
  readonly rpcUrl: string;
  readonly forkBlock: bigint;
  readonly forkBlockTimestamp: bigint;
  readonly stop: () => void;
}

function baseSepoliaRpc(): string {
  process.loadEnvFile(CONTRACTS_ENV_FILE);
  const url = process.env["BASE_SEPOLIA_RPC"];
  if (url === undefined || url === "") throw new Error("BASE_SEPOLIA_RPC is not set in contracts/.env; cannot fork");
  return url;
}

async function waitReady(rpcUrl: string, anvil: ChildProcess): Promise<bigint> {
  const client = createPublicClient({ chain: baseSepolia, transport: http(rpcUrl) });
  for (let attempt = 0; attempt < READY_ATTEMPTS; attempt += 1) {
    if (anvil.exitCode !== null) throw new Error(`anvil exited with code ${anvil.exitCode}`);
    try {
      return await client.getBlockNumber();
    } catch (error: unknown) {
      if (!(error instanceof Error)) throw error;
      await delay(READY_POLL_MS);
    }
  }
  throw new Error("anvil fork did not become ready");
}

export async function startBaseSepoliaFork(): Promise<Fork> {
  const rpcUrl = `http://127.0.0.1:${ANVIL_PORT}`;
  const anvil = spawn("anvil", ["--fork-url", baseSepoliaRpc(), "--port", String(ANVIL_PORT), "--silent"], { stdio: "ignore" });
  const stop = (): void => {
    anvil.kill("SIGTERM");
  };
  try {
    const forkBlock = await waitReady(rpcUrl, anvil);
    const client = createPublicClient({ chain: baseSepolia, transport: http(rpcUrl) });
    const block = await client.getBlock({ blockNumber: forkBlock });
    return { rpcUrl, forkBlock, forkBlockTimestamp: block.timestamp, stop };
  } catch (error: unknown) {
    stop();
    throw error;
  }
}
