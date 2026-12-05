import { createWalletClient, http, keccak256, type Address, type Hex } from "viem";
import { account, append, network, submitted } from "./context.ts";

export async function send(label: string, chainId: number, to: Address, data: Hex, role: "owner" | "funder" = "owner") {
  const previous = submitted().find((entry) => entry.label === label);
  if (previous !== undefined) throw new Error(`Already submitted ${label}: inspect ${previous.hash} before any new signing`);
  const { client, chain, rpcUrl } = network(chainId);
  if (await client.getChainId() !== chainId) throw new Error("RPC chain mismatch");
  const signer = account(role);
  const balance = await client.getBalance({ address: signer.address });
  const cap = chainId === 84532 ? 12_000_000n : 3_000_000n;
  const price = await client.getGasPrice();
  if (price > cap) throw new Error("Current gas quote exceeds proof fee cap");
  await client.call({ account: signer.address, to, data });
  const estimated = await client.estimateGas({ account: signer.address, to, data });
  const gas = (estimated * 130n + 99n) / 100n + 10_000n;
  const reserve = 5_000_000_000_000n;
  const l1Buffer = 5_000_000_000_000n;
  if (balance < reserve + gas * cap + l1Buffer) throw new Error("Proof wallet cannot cover maximum fees and its native reserve");
  const wallet = createWalletClient({ account: signer, chain, transport: http(rpcUrl) });
  const prepared = await wallet.prepareTransactionRequest({ to, data, value: 0n, gas, maxFeePerGas: cap, maxPriorityFeePerGas: 1_000_000n });
  const raw = await wallet.signTransaction(prepared);
  const hash = keccak256(raw);
  append("transactions", { label, chainId, from: signer.address, to, data, hash, nonce: prepared.nonce, gas, maxFeePerGas: cap, balanceBefore: balance, at: new Date().toISOString() });
  const actual = await client.sendRawTransaction({ serializedTransaction: raw });
  if (actual !== hash) throw new Error("Published transaction hash differs from the signed intent");
  console.log(JSON.stringify({ submitted: label, chainId, hash }));
  return hash;
}
