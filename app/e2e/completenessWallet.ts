import { expect, type Page } from "@playwright/test";
import { toFunctionSelector } from "viem";
import { OWNER } from "./chainMock.ts";

export const PAUSE_TX = `0x${"a1".repeat(32)}` as const;
export const RESUME_TX = `0x${"a2".repeat(32)}` as const;
export const APPROVAL_TX = `0x${"a3".repeat(32)}` as const;
export const FEE_TX = `0x${"a4".repeat(32)}` as const;

export async function installCompletenessWallet(page: Page) {
  await page.addInitScript(({ owner, pause, resume, approval, fee, pauseSelector, approvalSelector, feeSelector }) => {
    const handlers = new Map<string, Set<(value: unknown) => void>>();
    let chainId = "0x14a34";
    const provider = {
      request: ({ method, params }: { method: string; params?: readonly unknown[] }): Promise<unknown> => {
        if (method === "eth_accounts" || method === "eth_requestAccounts") return Promise.resolve([owner]);
        if (method === "eth_chainId") return Promise.resolve(chainId);
        if (method === "wallet_switchEthereumChain") {
          const target = params?.[0];
          if (typeof target !== "object" || target === null) return Promise.reject(new Error("Missing chain"));
          const next: unknown = Reflect.get(target, "chainId");
          if (typeof next !== "string") return Promise.reject(new Error("Invalid chain"));
          chainId = next;
          for (const handler of handlers.get("chainChanged") ?? []) handler(next);
          return Promise.resolve(null);
        }
        if (method === "eth_sendTransaction") {
          const target = params?.[0];
          if (typeof target !== "object" || target === null) return Promise.reject(new Error("Missing transaction"));
          const data: unknown = Reflect.get(target, "data");
          const sent = Number(localStorage.getItem("e2e.submitted") ?? "0");
          localStorage.setItem("e2e.submitted", String(sent + 1));
          localStorage.setItem("e2e.lastTransaction", JSON.stringify(target));
          const hash = typeof data !== "string" ? resume : data.startsWith(pauseSelector) ? pause : data.startsWith(approvalSelector) ? approval : data.startsWith(feeSelector) ? fee : resume;
          localStorage.setItem(`e2e.transaction:${hash}`, JSON.stringify(target));
          return Promise.resolve(hash);
        }
        return Promise.reject(Object.assign(new Error("Unsupported mock method"), { code: 4200 }));
      },
      on: (event: string, handler: (value: unknown) => void) => { const set = handlers.get(event) ?? new Set(); set.add(handler); handlers.set(event, set); },
      removeListener: (event: string, handler: (value: unknown) => void) => { handlers.get(event)?.delete(handler); },
    };
    const announce = () => window.dispatchEvent(new CustomEvent("eip6963:announceProvider", { detail: { info: { uuid: "completeness-wallet", name: "Completeness test wallet", rdns: "dev.alkawari.completeness", icon: "data:image/png;base64," }, provider } }));
    window.addEventListener("eip6963:requestProvider", announce);
  }, { owner: OWNER, pause: PAUSE_TX, resume: RESUME_TX, approval: APPROVAL_TX, fee: FEE_TX, pauseSelector: toFunctionSelector("pauseRule(uint256)"), approvalSelector: toFunctionSelector("approve(address,uint256)"), feeSelector: toFunctionSelector("depositTo(address)") });
}

export async function connectCompletenessWallet(page: Page) {
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("region", { name: "Wallet" }).getByRole("button", { name: "Connect wallet" }).click();
  await page.getByRole("dialog", { name: "Choose a wallet" }).getByRole("button", { name: "Completeness test wallet" }).click();
  await expect(page.getByTestId("my-promises").getByRole("link", { name: /Send 1 USDC/ })).toBeVisible();
}
