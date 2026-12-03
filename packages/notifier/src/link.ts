import type { Address } from "viem";
import type { TelegramApi } from "./telegram.ts";

export const LINK_WAIT_MS = 5 * 60 * 1_000;
export const LINK_POLL_SECONDS = 20;

export interface LinkDeps {
  readonly api: TelegramApi;
  readonly nowMs: () => number;
  readonly code: string;
}

export type LinkResult = { readonly ok: true; readonly chatId: number } | { readonly ok: false; readonly reason: string };

export function linkedText(owner: Address, deployment: number): string {
  return `Linked. Alkawari alerts for ${owner} (deployment ${deployment}) will arrive in this chat. They only ever link to basescan or uniscan; any other link is not from Alkawari.`;
}

export async function waitForCode(deps: LinkDeps): Promise<LinkResult> {
  const deadline = deps.nowMs() + LINK_WAIT_MS;
  let offset: number | null = null;
  while (deps.nowMs() < deadline) {
    const updates = await deps.api.getUpdates(offset, LINK_POLL_SECONDS);
    for (const update of updates) {
      offset = update.updateId + 1;
      if (update.chatId !== null && update.text?.trim() === deps.code) return { ok: true, chatId: update.chatId };
    }
  }
  return { ok: false, reason: "No message with the code arrived within 5 minutes. Nothing was linked; run link again." };
}
