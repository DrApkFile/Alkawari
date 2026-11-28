import { getAddress, type Hex } from "viem";
import { TESTNET_REGISTRY, type ChainEntry } from "@alkawari/core";
import { startFork, type Fork, type ForkNetwork } from "./fork.ts";
import { forkClients, type ForkClients } from "./forkClients.ts";
import type { ForkSide } from "./forkRun.ts";

export const FORK_PAYER = getAddress("0x70997970C51812dc3A010C7d01b50e0d17dc79C8");

interface Started {
  readonly fork: Fork;
  readonly side: ForkSide;
}

export interface ForkPool {
  readonly now: () => Promise<bigint>;
  readonly side: (chainId: number) => Promise<ForkSide>;
  readonly isolated: <T>(run: () => Promise<T>) => Promise<T>;
  readonly describe: () => readonly { network: ForkNetwork; chainId: number; forkBlock: string; forkBlockTimestamp: string }[];
  readonly stop: () => void;
}

function chainOf(chainId: number): ChainEntry {
  const chain = TESTNET_REGISTRY.chains.find((entry) => entry.chainId === chainId);
  if (chain === undefined) throw new Error(`registry has no chain ${chainId}`);
  return chain;
}

async function launch(chain: ChainEntry): Promise<Started> {
  const fork = await startFork(chain.network);
  const clients: ForkClients = forkClients(fork.rpcUrl, fork.chain);
  return { fork, side: { clients, chain } };
}

export async function startForkPool(): Promise<ForkPool> {
  const started = new Map<number, Started>();
  const base = TESTNET_REGISTRY.chains.find((chain) => chain.network === "base");
  if (base === undefined) throw new Error("registry has no base chain");
  started.set(base.chainId, await launch(base));
  const side = async (chainId: number): Promise<ForkSide> => {
    const known = started.get(chainId);
    if (known !== undefined) return known.side;
    const fresh = await launch(chainOf(chainId));
    started.set(chainId, fresh);
    return fresh.side;
  };
  const now = async (): Promise<bigint> => {
    const first = started.get(base.chainId);
    if (first === undefined) throw new Error("base fork is not running");
    return (await first.side.clients.pub.getBlock()).timestamp;
  };
  const isolated = async <T>(run: () => Promise<T>): Promise<T> => {
    await Promise.all(TESTNET_REGISTRY.chains.map((chain) => side(chain.chainId)));
    const snapshots: [Started, Hex][] = await Promise.all([...started.values()].map(async (entry): Promise<[Started, Hex]> => [entry, await entry.side.clients.test.snapshot()]));
    try {
      return await run();
    } finally {
      await Promise.all(snapshots.map(([entry, id]) => entry.side.clients.test.revert({ id })));
    }
  };
  const describe = () => [...started.values()].map((entry) => ({
    network: entry.fork.network, chainId: entry.side.chain.chainId, forkBlock: entry.fork.forkBlock.toString(), forkBlockTimestamp: entry.fork.forkBlockTimestamp.toString(),
  }));
  const stop = (): void => {
    for (const entry of started.values()) entry.fork.stop();
  };
  return { now, side, isolated, describe, stop };
}
