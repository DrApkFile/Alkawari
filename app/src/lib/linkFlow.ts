import type { Address } from "viem";
import type { HostedBotClient } from "./hostedBot.ts";
import type { WalletResult } from "./wallet.ts";

export const LINK_POLL_MS = 4_000;
export const LINK_WAIT_MS = 10 * 60 * 1_000;

export type LinkStep =
  | { readonly phase: "idle" }
  | { readonly phase: "requesting" }
  | { readonly phase: "signing"; readonly message: string }
  | { readonly phase: "verifying" }
  | { readonly phase: "waiting"; readonly botUrl: string }
  | { readonly phase: "linked" }
  | { readonly phase: "failed"; readonly reason: string };

export interface LinkFlowDeps {
  readonly client: HostedBotClient;
  readonly sign: (message: string) => Promise<WalletResult<string>>;
  readonly open: (url: string) => void;
  readonly wait: (ms: number) => Promise<void>;
  readonly nowMs: () => number;
  readonly report: (step: LinkStep) => void;
}

export async function runLinkFlow(deps: LinkFlowDeps, wallet: Address): Promise<LinkStep> {
  const done = (step: LinkStep): LinkStep => { deps.report(step); return step; };
  deps.report({ phase: "requesting" });
  const start = await deps.client.start(wallet);
  if (!start.ok) return done({ phase: "failed", reason: start.message });
  deps.report({ phase: "signing", message: start.value.message });
  const signed = await deps.sign(start.value.message);
  if (!signed.ok) return done({ phase: "failed", reason: signed.message });
  deps.report({ phase: "verifying" });
  const verified = await deps.client.verify(start.value.code, signed.value);
  if (!verified.ok) return done({ phase: "failed", reason: verified.message });
  deps.report({ phase: "waiting", botUrl: verified.value.botUrl });
  deps.open(verified.value.botUrl);
  const deadline = deps.nowMs() + LINK_WAIT_MS;
  while (deps.nowMs() < deadline) {
    await deps.wait(LINK_POLL_MS);
    const status = await deps.client.status(start.value.code);
    if (!status.ok) continue;
    if (status.value.state === "linked") return done({ phase: "linked" });
    if (status.value.state === "expired" || status.value.state === "unknown") break;
  }
  return done({ phase: "failed", reason: "The code expired before Telegram confirmed the link. Nothing was linked; start again." });
}
