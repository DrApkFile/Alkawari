import { createPublicClient, createTestClient, createWalletClient, http, type Address, type Chain, type Hash } from "viem";
import { baseSepolia } from "viem/chains";

export function forkClients(rpcUrl: string, chain: Chain = baseSepolia) {
  const transport = http(rpcUrl);
  return {
    pub: createPublicClient({ chain, transport }),
    test: createTestClient({ chain, mode: "anvil", transport }),
    wallet: createWalletClient({ chain, transport }),
  };
}

export type ForkClients = ReturnType<typeof forkClients>;

export async function mined(clients: ForkClients, hash: Hash) {
  const receipt = await clients.pub.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error(`transaction ${hash} reverted`);
  return receipt;
}

export async function asImpersonated<T>(clients: ForkClients, account: Address, run: () => Promise<T>): Promise<T> {
  await clients.test.impersonateAccount({ address: account });
  await clients.test.setBalance({ address: account, value: 10n ** 18n });
  try {
    return await run();
  } finally {
    await clients.test.stopImpersonatingAccount({ address: account });
  }
}
