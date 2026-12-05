import { createWalletClient, custom, getAddress, numberToHex, type Address, type EIP1193Provider, type Hex } from "viem";
import { chainInfo } from "./chains.ts";

export interface TxRequest {
  readonly chainId: number;
  readonly to: Address;
  readonly data: Hex;
  readonly value?: bigint;
}

export type WalletResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly message: string };

const USER_REJECTED = 4001;
const CHAIN_NOT_ADDED = 4902;

function errorCode(error: unknown): number | null {
  if (typeof error !== "object" || error === null) return null;
  const code: unknown = Reflect.get(error, "code");
  if (typeof code === "number") return code;
  const cause: unknown = Reflect.get(error, "cause");
  return cause === error ? null : errorCode(cause);
}

function walletMessage(error: unknown, what: string): string {
  if (errorCode(error) === USER_REJECTED) return `You declined to ${what} in your wallet. Nothing was sent.`;
  if (what === "send the transaction") return "The wallet did not return a transaction hash. Submission status is unknown. Check your wallet activity and the explorer before trying again.";
  const detail = error instanceof Error ? error.message.split("\n")[0] ?? "" : "";
  return `The wallet could not ${what}${detail === "" ? "" : `: ${detail}`}. If you saw no confirmation, nothing was sent.`;
}

export async function connectWallet(provider: EIP1193Provider): Promise<WalletResult<Address>> {
  try {
    const accounts = await provider.request({ method: "eth_requestAccounts" });
    const first = accounts[0];
    if (first === undefined) return { ok: false, message: "The wallet returned no account." };
    return { ok: true, value: getAddress(first) };
  } catch (error) {
    return { ok: false, message: walletMessage(error, "connect") };
  }
}

export async function switchToChain(provider: EIP1193Provider, chainId: number): Promise<WalletResult<null>> {
  const found = chainInfo(chainId);
  if (found === null) return { ok: false, message: `Alkawari has no settings for chain ${chainId}.` };
  try {
    await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: numberToHex(chainId) }] });
    return { ok: true, value: null };
  } catch (error) {
    if (errorCode(error) !== CHAIN_NOT_ADDED) return { ok: false, message: walletMessage(error, `switch to ${found.name}`) };
  }
  try {
    await provider.request({
      method: "wallet_addEthereumChain",
      params: [{ chainId: numberToHex(chainId), chainName: found.name, nativeCurrency: found.chain.nativeCurrency, rpcUrls: [found.rpcUrl], blockExplorerUrls: [found.explorer] }],
    });
    return { ok: true, value: null };
  } catch (error) {
    return { ok: false, message: walletMessage(error, `add ${found.name}`) };
  }
}

export async function sendTx(provider: EIP1193Provider, from: Address, tx: TxRequest): Promise<WalletResult<Hex>> {
  const found = chainInfo(tx.chainId);
  if (found === null) return { ok: false, message: `Alkawari has no settings for chain ${tx.chainId}.` };
  try {
    const client = createWalletClient({ chain: found.chain, transport: custom(provider) });
    const hash = await client.sendTransaction({ account: from, to: tx.to, data: tx.data, chain: found.chain, ...(tx.value === undefined ? {} : { value: tx.value }) });
    return { ok: true, value: hash };
  } catch (error) {
    return { ok: false, message: walletMessage(error, "send the transaction") };
  }
}

export async function signMessage(provider: EIP1193Provider, from: Address, message: string): Promise<WalletResult<Hex>> {
  try {
    const client = createWalletClient({ transport: custom(provider) });
    return { ok: true, value: await client.signMessage({ account: from, message }) };
  } catch (error) {
    return { ok: false, message: walletMessage(error, "sign the message") };
  }
}
