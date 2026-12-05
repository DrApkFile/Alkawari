import type { BrowserContext } from "@playwright/test";
import { getAddress, type Hex } from "viem";
import { z } from "zod";
import { addresses, network } from "./context.ts";
import { send } from "./sign.ts";

const requestSchema = z.strictObject({ chainId: z.number().int(), method: z.string(), params: z.array(z.unknown()).optional() });
const transactionSchema = z.strictObject({ from: z.string(), to: z.string(), data: z.string().regex(/^0x[0-9a-fA-F]*$/), value: z.string().optional(), gas: z.string().optional(), gasPrice: z.string().optional(), maxFeePerGas: z.string().optional(), maxPriorityFeePerGas: z.string().optional(), nonce: z.string().optional(), type: z.string().optional(), chainId: z.string().optional() });
export async function install(context: BrowserContext, permitted: Map<string, string>) {
  await context.exposeBinding("goalsProofRequest", async (_source, raw: unknown) => {
    const request = requestSchema.parse(raw);
    const { rpcUrl } = network(request.chainId);
    if (request.method === "eth_sendTransaction") {
      const tx = transactionSchema.parse(request.params?.[0]);
      if (getAddress(tx.from) !== addresses.owner || (tx.value !== undefined && BigInt(tx.value) !== 0n)) throw new Error("Proof owner or native-value violation");
      const label = permitted.get(`${request.chainId}:${tx.to.toLowerCase()}:${tx.data}`);
      if (label === undefined) throw new Error("Transaction has no independently verified proof authorization");
      return send(label, request.chainId, getAddress(tx.to), tx.data as Hex);
    }
    if (!/^eth_(blockNumber|getBalance|getCode|getTransactionCount|getTransactionReceipt|getTransactionByHash|call|estimateGas|gasPrice|maxPriorityFeePerGas|feeHistory|getBlockByNumber|getBlockByHash|getLogs)$/.test(request.method)) throw new Error("Unsupported proof RPC method");
    const response = await fetch(rpcUrl, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: request.method, params: request.params ?? [] }), signal: AbortSignal.timeout(30_000) });
    const body = z.strictObject({ jsonrpc: z.literal("2.0"), id: z.literal(1), result: z.unknown().optional(), error: z.strictObject({ code: z.number(), message: z.string(), data: z.unknown().optional() }).optional() }).parse(await response.json());
    if (body.error !== undefined) throw new Error(body.error.message);
    return body.result;
  });
  await context.addInitScript(({ address }) => {
    Reflect.set(globalThis, "__name", (value: unknown) => value);
    let chainId = Number(sessionStorage.getItem("goalsProof.chainId") ?? "84532");
    let connected = false;
    const listeners = new Map<string, Set<(value: unknown) => void>>();
    const provider = {
      on: (event: string, listener: (value: unknown) => void) => { const set = listeners.get(event) ?? new Set(); set.add(listener); listeners.set(event, set); },
      removeListener: (event: string, listener: (value: unknown) => void) => { listeners.get(event)?.delete(listener); },
      request: async ({ method, params }: { method: string; params?: readonly unknown[] }): Promise<unknown> => {
        if (method === "eth_requestAccounts") { connected = true; return [address]; }
        if (method === "eth_accounts") return connected || localStorage.getItem("alkawari.wallet.v1") !== null ? [address] : [];
        if (method === "eth_chainId") return `0x${chainId.toString(16)}`;
        if (method === "wallet_switchEthereumChain" || method === "wallet_addEthereumChain") {
          const value: unknown = params?.[0];
          const next = Number(typeof value === "object" && value !== null ? Reflect.get(value, "chainId") : NaN);
          if (next !== 84532 && next !== 1301) throw new Error("Testnet proof only");
          chainId = next; sessionStorage.setItem("goalsProof.chainId", String(next));
          for (const listener of listeners.get("chainChanged") ?? []) listener(`0x${next.toString(16)}`);
          return null;
        }
        if (method === "wallet_revokePermissions") { connected = false; return null; }
        const binding = Reflect.get(window, "goalsProofRequest") as (value: unknown) => Promise<unknown>;
        return binding({ chainId, method, ...(params === undefined ? {} : { params }) });
      },
    };
    Reflect.set(window, "ethereum", provider);
    const announce = () => { window.dispatchEvent(new CustomEvent("eip6963:announceProvider", { detail: { info: { uuid: "159c495c-8453-4321-8007-000000000001", name: "Goals live proof · testnet only", rdns: "app.alkawari.goalsproof", icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><circle cx='16' cy='16' r='16' fill='%231e325a'/></svg>" }, provider } })); };
    window.addEventListener("eip6963:requestProvider", announce); announce();
  }, { address: addresses.owner });
}
