import { appendFileSync } from "node:fs";
import type { BrowserContext } from "@playwright/test";
import { createWalletClient, getAddress, http, type Chain, type Hex } from "viem";
import { baseSepolia, unichainSepolia } from "viem/chains";
import { z } from "zod";
import { EVIDENCE, NFT, recorderAccount } from "./settings.ts";

const chains: Readonly<Record<number, Chain>> = { 84532: baseSepolia, 1301: unichainSepolia };
const allowedTo = new Set([
  "0x036cbd53842c5426634e7929541ec2318f3dcf7e",
  "0x31d0220469e10c4e71834a79b1f276d740d3768f",
  "0x9ca7a8d95ccd2673e080ba1b68d90c153b34b487",
  "0xb7a3e0ef4c003e6780e08c5a302a7568bf52e372",
  NFT.toLowerCase(),
]);
const requestSchema = z.strictObject({ chainId: z.number().int(), method: z.string(), params: z.array(z.unknown()).optional() });
const txSchema = z.strictObject({ from: z.string(), to: z.string(), data: z.string().regex(/^0x[0-9a-fA-F]*$/), value: z.string().optional(), gas: z.string().optional(), gasPrice: z.string().optional(), maxFeePerGas: z.string().optional(), maxPriorityFeePerGas: z.string().optional(), nonce: z.string().optional(), type: z.string().optional(), chainId: z.string().optional() });

export function rpcUrl(chainId: number): string {
  const key = chainId === 84532 ? "BASE_SEPOLIA_RPC" : chainId === 1301 ? "UNICHAIN_SEPOLIA_RPC" : null;
  const url = key === null ? undefined : process.env[key];
  if (url === undefined) throw new Error("A supported testnet RPC is required");
  return url;
}

export async function installProvider(context: BrowserContext) {
  const account = recorderAccount();
  await context.exposeBinding("alkawariRecorderRequest", async (_source, raw: unknown) => {
    const request = requestSchema.parse(raw);
    const chain = chains[request.chainId];
    if (chain === undefined) throw new Error("Recorder supports testnets 84532 and 1301 only");
    if (request.method === "eth_sendTransaction") {
      const tx = txSchema.parse(request.params?.[0]);
      if (getAddress(tx.from) !== account.address || !allowedTo.has(tx.to.toLowerCase())) throw new Error("Transaction outside the recording scope");
      if (tx.value !== undefined && BigInt(tx.value) !== 0n) throw new Error("Recording transactions must not transfer native currency");
      const client = createWalletClient({ account, chain, transport: http(rpcUrl(chain.id)) });
      const hash = await client.sendTransaction({ to: getAddress(tx.to), data: tx.data as Hex });
      appendFileSync(`${EVIDENCE}/transactions.jsonl`, `${JSON.stringify({ at: new Date().toISOString(), chainId: chain.id, from: account.address, to: tx.to, data: tx.data, hash })}\n`);
      console.log(JSON.stringify({ transaction: hash, chainId: chain.id }));
      return hash;
    }
    if (!/^eth_(chainId|blockNumber|getBalance|getCode|getTransactionCount|getTransactionReceipt|getTransactionByHash|call|estimateGas|gasPrice|maxPriorityFeePerGas|feeHistory|getBlockByNumber|getBlockByHash|getLogs)$/.test(request.method)) throw new Error("Unsupported recorder RPC method");
    const reply = await fetch(rpcUrl(chain.id), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: request.method, params: request.params ?? [] }) });
    const body = z.strictObject({ jsonrpc: z.literal("2.0"), id: z.literal(1), result: z.unknown().optional(), error: z.strictObject({ code: z.number(), message: z.string(), data: z.unknown().optional() }).optional() }).parse(await reply.json());
    if (body.error !== undefined) throw new Error(body.error.message);
    return body.result;
  });
  await context.addInitScript(({ address }) => {
    Reflect.set(globalThis, "__name", (value: unknown) => value);
    const root = window as unknown as {
      ethereum: unknown;
      alkawariRecorderRequest: (request: { chainId: number; method: string; params?: readonly unknown[] }) => Promise<unknown>;
    };
    let chainId = Number(sessionStorage.getItem("recorder.chainId") ?? "84532");
    let connected = false;
    const listeners = new Map<string, Set<(...values: unknown[]) => void>>();
    const provider = {
      isMetaMask: false,
      on: (event: string, listener: (...values: unknown[]) => void) => {
        const set = listeners.get(event) ?? new Set();
        set.add(listener);
        listeners.set(event, set);
      },
      removeListener: (event: string, listener: (...values: unknown[]) => void) => { listeners.get(event)?.delete(listener); },
      request: async ({ method, params }: { method: string; params?: readonly unknown[] }): Promise<unknown> => {
        if (method === "eth_requestAccounts") { connected = true; return [address]; }
        if (method === "eth_accounts") return connected || localStorage.getItem("alkawari.wallet.v1") !== null ? [address] : [];
        if (method === "eth_chainId") return `0x${chainId.toString(16)}`;
        if (method === "wallet_switchEthereumChain" || method === "wallet_addEthereumChain") {
          const next = Number((params?.[0] as { chainId: string }).chainId);
          if (![84532, 1301].includes(next)) throw new Error("Testnet only");
          chainId = next;
          sessionStorage.setItem("recorder.chainId", String(next));
          for (const listener of listeners.get("chainChanged") ?? []) listener(`0x${next.toString(16)}`);
          return null;
        }
        if (method === "wallet_revokePermissions") { connected = false; return null; }
        return root.alkawariRecorderRequest({ chainId, method, ...(params === undefined ? {} : { params }) });
      },
    };
    root.ethereum = provider;
    const announce = () => { window.dispatchEvent(new CustomEvent("eip6963:announceProvider", { detail: { info: { uuid: "6f6d90cc-8453-4321-8007-000000000001", name: "Alkawari Recorder · testnet only", rdns: "app.alkawari.recorder", icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='16' fill='%231e325a'/><text x='9' y='23' fill='white'>A</text></svg>" }, provider } })); };
    window.addEventListener("eip6963:requestProvider", announce);
    announce();
  }, { address: account.address });
}
