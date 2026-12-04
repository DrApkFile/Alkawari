import { deploymentFor } from "../chains.ts";
import { logSource, publicClient } from "../clients.ts";
import { liveReadBackIo } from "../readback.ts";
import type { ScannerIo } from "./ruleScanner.ts";

export const liveScannerIo: ScannerIo = {
  source: logSource,
  latest: async (chainId) => {
    const block = await publicClient(chainId).getBlock({ blockTag: "latest" });
    return { number: block.number, timestamp: block.timestamp };
  },
  timeOf: async (chainId, block) => (await publicClient(chainId).getBlock({ blockNumber: block })).timestamp,
  createdAt: async (ref) => {
    const deployment = deploymentFor(ref.deployment, ref.chainId);
    if (deployment?.abi !== "v3") return null;
    return (await liveReadBackIo.getRuleView(ref.chainId, deployment.executor, ref.ruleId)).createdAt;
  },
};
