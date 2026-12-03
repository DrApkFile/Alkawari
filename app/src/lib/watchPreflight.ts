import { encodeFunctionData, type Address, type Hex } from "viem";
import { decodeCreateRuleCalldata, TESTNET_LIMITS, TriggerKind } from "@alkawari/core";
import { WATCH_READ_ABI } from "./abi.ts";
import { mapPreflightError, NOTHING_SENT, type StepResult } from "./preflight.ts";

export const ERC165_GAS = 30_000n;
const ERC165_ID: Hex = "0x01ffc9a7";
const INVALID_ID: Hex = "0xffffffff";
const ERC721_ID: Hex = "0x80ac58cd";
const ONE_WORD_HEX_LENGTH = 66;

export type InterfaceAnswer = "yes" | "no" | "no_answer";

export interface WatchClient {
  readonly code: (address: Address) => Promise<Hex | undefined>;
  readonly call: (to: Address, data: Hex, gas: bigint) => Promise<Hex | undefined>;
  readonly activeWatches: (executor: Address, owner: Address) => Promise<bigint>;
}

export interface WatchReport {
  readonly limit: StepResult;
  readonly nft: StepResult | null;
}

export interface WatchTarget {
  readonly chainName: string;
  readonly executor: Address;
  readonly owner: Address;
  readonly createRuleData: Hex;
}

export function answerOf(returned: Hex | undefined): InterfaceAnswer {
  if (returned === undefined || returned.length !== ONE_WORD_HEX_LENGTH) return "no_answer";
  const word = BigInt(returned);
  if (word > 1n) return "no_answer";
  return word === 1n ? "yes" : "no";
}

export function isErc721(answers: { readonly erc165: InterfaceAnswer; readonly invalid: InterfaceAnswer; readonly erc721: InterfaceAnswer }): boolean {
  return answers.erc165 === "yes" && answers.invalid === "no" && answers.erc721 === "yes";
}

async function ask(client: WatchClient, nft: Address, id: Hex): Promise<InterfaceAnswer> {
  const data = encodeFunctionData({ abi: WATCH_READ_ABI, functionName: "supportsInterface", args: [id] });
  try {
    return answerOf(await client.call(nft, data, ERC165_GAS));
  } catch (error) {
    if (mapPreflightError(error).kind === "unchecked") throw error;
    return "no_answer";
  }
}

export async function checkNft(client: WatchClient, nft: Address, chainName: string): Promise<StepResult> {
  let code: Hex | undefined;
  try {
    code = await client.code(nft);
  } catch {
    return { kind: "unchecked", message: `Could not read ${nft} on ${chainName}, so the NFT check did not run. ${NOTHING_SENT}` };
  }
  const notNft = { kind: "reverts", name: "NotAnNft" } as const;
  if (code === undefined || code === "0x") return { ...notNft, message: `The chain says ${nft} has no contract code on ${chainName}, so it is not an ERC-721 contract. ${NOTHING_SENT}` };
  let answers: readonly [InterfaceAnswer, InterfaceAnswer, InterfaceAnswer];
  try {
    answers = await Promise.all([ask(client, nft, ERC165_ID), ask(client, nft, INVALID_ID), ask(client, nft, ERC721_ID)]);
  } catch {
    return { kind: "unchecked", message: `Could not reach ${chainName} to ask ${nft} which interfaces it supports, so the NFT check did not run. ${NOTHING_SENT}` };
  }
  const [erc165, invalid, erc721] = answers;
  if (isErc721({ erc165, invalid, erc721 })) return { kind: "passes" };
  return { ...notNft, message: `The chain says ${nft} is not an ERC-721 contract on ${chainName} (ERC-165 answers: ${erc165}, ${invalid}, ${erc721}). ${NOTHING_SENT}` };
}

export async function checkWatchLimit(client: WatchClient, executor: Address, owner: Address): Promise<StepResult> {
  let active: bigint;
  try {
    active = await client.activeWatches(executor, owner);
  } catch {
    return { kind: "unchecked", message: `Could not read how many NFT and approval alerts your wallet has, so the limit was not checked. ${NOTHING_SENT}` };
  }
  const max = TESTNET_LIMITS.MAX_WATCH_RULES_PER_OWNER;
  if (active < max) return { kind: "passes" };
  return { kind: "reverts", name: "WATCH_LIMIT_REACHED", message: `Your wallet already has ${active.toString()} active NFT and approval alerts on this executor, the most allowed (${max.toString()}). Cancel one first. ${NOTHING_SENT}` };
}

export async function runWatchPreflight(client: WatchClient, target: WatchTarget): Promise<WatchReport | null> {
  const input = decodeCreateRuleCalldata(target.createRuleData);
  if (input === null || (input.triggerKind !== TriggerKind.NFT_SENT && input.triggerKind !== TriggerKind.APPROVAL_GIVEN)) return null;
  const [limit, nft] = await Promise.all([
    checkWatchLimit(client, target.executor, target.owner),
    input.triggerKind === TriggerKind.NFT_SENT ? checkNft(client, input.triggerToken, target.chainName) : Promise.resolve(null),
  ]);
  return { limit, nft };
}

export function watchPasses(report: WatchReport | null): boolean {
  return report === null || (report.limit.kind === "passes" && (report.nft === null || report.nft.kind === "passes"));
}
