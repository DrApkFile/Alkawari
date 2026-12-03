import type { Address, Hex, Log } from "viem";
import type { DeploymentEntry } from "@alkawari/core";
import { alertExecutorLog, alertFailureLog, onTriggerCall, onWatchCall, ruleIdOfCall, ruleViewResult } from "../../core/test/alertLogs.ts";
import type { ChainSource, LogQuery } from "../src/pass.ts";
import type { ContractReader } from "../src/rules.ts";
import type { SendResult, TelegramApi, Update } from "../src/telegram.ts";

export const BASE = 84532;
export const EXECUTOR: Address = "0x9cA7A8D95ccd2673e080Ba1b68D90C153b34b487";
export const PROXY: Address = "0x476F44b11F5C942c58f4c8E3d0300E5710743585";
export const OWNER: Address = "0x2B40C3271B664f096D888569577dA82bFF6Cf234";
export const STRANGER: Address = "0xA1ddEB46A1060C8970E68C3dA34427B1a7B91D4b";
export const SPENDER: Address = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed";
export const USDC: Address = "0x036CbD53842c5426634e7929541eC2318f3dCF7e";
export const NFT: Address = "0x2CB6B1687C2520B0b7F94604B9BC76D4c1Dacc68";
export const KEY: Hex = `0x${"ab".repeat(32)}`;
export const ORIGIN: Hex = `0x${"cd".repeat(32)}`;
export const TOKEN = "1234567890:AAbbCCddEEffGGhhIIjjKKllMMnnOOppQQr";
export const CHAT = 4242;

export const DEPLOYMENT: DeploymentEntry = {
  deployment: 3, abi: "v3", current: true, label: "deployment 3", lasnaEngine: null, lasnaDeployBlock: null,
  chains: [{ chainId: BASE, executor: EXECUTOR, engine: EXECUTOR, callbackProxy: PROXY, deployBlock: 1n }],
};

export const CHAINS = { [BASE]: { name: "Base Sepolia", explorer: "https://sepolia.basescan.org", logRange: 50n } };

export function executorLog(eventName: string, args: Readonly<Record<string, unknown>>, blockNumber: bigint): Log {
  return alertExecutorLog(eventName, args, blockNumber);
}

export function failureLog(target: Address, payload: Hex, blockNumber: bigint): Log {
  return alertFailureLog(target, payload, blockNumber);
}

export function onWatchPayload(ruleId: bigint): Hex {
  return onWatchCall(ruleId, STRANGER);
}

export function onTriggerPayload(ruleId: bigint): Hex {
  return onTriggerCall(ruleId);
}

export function fakeChain(latest: bigint, logs: readonly Log[]): ChainSource & { readonly queries: LogQuery[] } {
  const queries: LogQuery[] = [];
  return {
    queries,
    latest: () => Promise.resolve(latest),
    logs: (_chainId, query, from, to) => {
      queries.push(query);
      return Promise.resolve(logs.filter((log) => log.address.toLowerCase() === query.address.toLowerCase() && log.blockNumber !== null && log.blockNumber >= from && log.blockNumber <= to));
    },
  };
}

export interface RuleFixture { readonly owner: Address; readonly triggerKind: number; readonly triggerContract: Address }

export function fakeReader(rules: Readonly<Record<string, RuleFixture>>): ContractReader & { reads: number } {
  const reader = {
    reads: 0,
    call: (_chainId: number, _to: Address, data: Hex) => {
      reader.reads += 1;
      const rule = rules[ruleIdOfCall(data).toString()];
      if (rule === undefined) return Promise.reject(new Error("RuleNotFound"));
      return Promise.resolve(ruleViewResult({ ...rule, actionToken: USDC, recipient: SPENDER }));
    },
  };
  return reader;
}

export function fakeTelegram(replies: SendResult[] = [], updates: Update[][] = []): TelegramApi & { readonly sent: { chatId: number; text: string }[] } {
  const sent: { chatId: number; text: string }[] = [];
  let messageId = 100;
  return {
    sent,
    getUpdates: () => Promise.resolve(updates.shift() ?? []),
    sendMessage: (chatId, text) => {
      const reply = replies.shift();
      if (reply !== undefined && reply.kind !== "sent") return Promise.resolve(reply);
      messageId += 1;
      sent.push({ chatId, text });
      return Promise.resolve({ kind: "sent", messageId });
    },
  };
}
