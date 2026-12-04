import type { EIP1193Provider } from "viem";
import { z } from "zod";

export const ANNOUNCE_EVENT = "eip6963:announceProvider";
export const REQUEST_EVENT = "eip6963:requestProvider";
export const FALLBACK_ID = "window.ethereum";
export const INSTALL_WALLET_URL = "https://ethereum.org/en/wallets/find-wallet/";
export const FALLBACK_NOTE = "No wallet announced itself (EIP-6963), so Alkawari is using window.ethereum.";

export interface WalletChoice {
  readonly id: string;
  readonly name: string;
  readonly rdns: string;
  readonly icon: string | null;
  readonly provider: EIP1193Provider;
  readonly fallback: boolean;
}

const infoSchema = z.object({ uuid: z.string().min(1), name: z.string().min(1), icon: z.string(), rdns: z.string() });

function isProvider(value: unknown): value is EIP1193Provider {
  return typeof value === "object" && value !== null && typeof Reflect.get(value, "request") === "function";
}

function safeIcon(icon: string): string | null {
  return /^data:image\/(svg\+xml|png|jpeg|webp|gif)[;,]/.test(icon) ? icon : null;
}

export function parseAnnouncement(detail: unknown): WalletChoice | null {
  if (typeof detail !== "object" || detail === null) return null;
  const info = infoSchema.safeParse(Reflect.get(detail, "info"));
  const provider: unknown = Reflect.get(detail, "provider");
  if (!info.success || !isProvider(provider)) return null;
  return { id: info.data.uuid, name: info.data.name, rdns: info.data.rdns, icon: safeIcon(info.data.icon), provider, fallback: false };
}

export function addAnnounced(list: readonly WalletChoice[], choice: WalletChoice): readonly WalletChoice[] {
  return list.some((item) => item.id === choice.id) ? list : [...list, choice];
}

export function walletChoices(announced: readonly WalletChoice[], injected: unknown): readonly WalletChoice[] {
  if (announced.length > 0) return announced;
  if (!isProvider(injected)) return [];
  return [{ id: FALLBACK_ID, name: "Browser wallet (window.ethereum)", rdns: FALLBACK_ID, icon: null, provider: injected, fallback: true }];
}

export function listenForWallets(target: EventTarget, onWallet: (choice: WalletChoice) => void): () => void {
  const handler = (event: Event) => {
    const choice = parseAnnouncement(Reflect.get(event, "detail"));
    if (choice !== null) onWallet(choice);
  };
  target.addEventListener(ANNOUNCE_EVENT, handler);
  target.dispatchEvent(new Event(REQUEST_EVENT));
  return () => { target.removeEventListener(ANNOUNCE_EVENT, handler); };
}
