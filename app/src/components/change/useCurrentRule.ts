"use client";

import { useCallback, useState } from "react";
import type { Hex } from "viem";
import { decodeRuleFields, TESTNET_REGISTRY, type AddressBookEntry } from "@alkawari/core";
import type { CurrentRule } from "../../lib/change/review.ts";
import { liveReadBackIo, readRuleBack, type RuleTarget } from "../../lib/readback.ts";

export type CurrentView =
  | { readonly phase: "idle" }
  | { readonly phase: "reading" }
  | { readonly phase: "failed"; readonly message: string }
  | { readonly phase: "ready"; readonly current: CurrentRule };

export function useCurrentRule(target: RuleTarget, ruleId: bigint) {
  const { chainId, executor } = target;
  const [view, setView] = useState<CurrentView>({ phase: "idle" });

  const read = useCallback(async (createTx: Hex, book: readonly AddressBookEntry[]) => {
    setView({ phase: "reading" });
    const back = await readRuleBack(liveReadBackIo, target, ruleId, createTx);
    if (!back.ok) {
      setView({ phase: "failed", message: back.message });
      return;
    }
    const decoded = decodeRuleFields({ chainId, rule: back.value.rule, created: back.value.created, addressBook: book, registry: TESTNET_REGISTRY, executor });
    if (!decoded.ok) {
      setView({ phase: "failed", message: `The rule read back from the chain could not be decoded (${decoded.problem} on ${decoded.field}). Nothing changed.` });
      return;
    }
    setView({ phase: "ready", current: { ruleId, fields: decoded.fields, rule: back.value.rule, chainNow: back.value.chainNow } });
  }, [target, chainId, executor, ruleId]);

  return { view, read };
}
