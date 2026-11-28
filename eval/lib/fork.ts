import { spawn, type ChildProcess } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { createPublicClient, http, type Chain } from "viem";
import { baseSepolia, unichainSepolia } from "viem/chains";
import { CONTRACTS_ENV_FILE } from "./paths.ts";

const READY_POLL_MS = 250;
const READY_ATTEMPTS = 120;

export type ForkNetwork = "base" | "unichain";

const FORKS: Readonly<Record<ForkNetwork, { readonly chain: Chain; readonly rpcEnv: string; readonly port: number }>> = {
  base: { chain: baseSepolia, rpcEnv: "BASE_SEPOLIA_RPC", port: 8_647 },
  unichain: { chain: unichainSepolia, rpcEnv: "UNICHAIN_SEPOLIA_RPC", port: 8_648 },
};

export interface Fork {
  readonly network: ForkNetwork;
  readonly chain: Chain;
  readonly rpcUrl: string;
  readonly forkBlock: bigint;
  readonly forkBlockTimestamp: bigint;
  readonly stop: () => void;
}

function upstreamRpc(name: string): string {
  process.loadEnvFile(CONTRACTS_ENV_FILE);
  const url = process.env[name];
  if (url === undefined || url === "") throw new Error(`${name} is not set in contracts/.env; cannot fork`);
  return url;
}

async function waitReady(rpcUrl: string, chain: Chain, anvil: ChildProcess): Promise<bigint> {
  const client = createPublicClient({ chain, transport: http(rpcUrl) });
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

export async function startFork(network: ForkNetwork): Promise<Fork> {
  const { chain, rpcEnv, port } = FORKS[network];
  const rpcUrl = `http://127.0.0.1:${port}`;
  const anvil = spawn("anvil", ["--fork-url", upstreamRpc(rpcEnv), "--port", String(port), "--silent"], { stdio: "ignore" });
  const stop = (): void => {
    anvil.kill("SIGTERM");
  };
  try {
    const forkBlock = await waitReady(rpcUrl, chain, anvil);
    const client = createPublicClient({ chain, transport: http(rpcUrl) });
    const block = await client.getBlock({ blockNumber: forkBlock });
    return { network, chain, rpcUrl, forkBlock, forkBlockTimestamp: block.timestamp, stop };
  } catch (error: unknown) {
    stop();
    throw error;
  }
}

export async function startBaseSepoliaFork(): Promise<Fork> {
  return startFork("base");
}
