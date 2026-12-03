"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { logSource, publicClient } from "../../lib/clients.ts";
import type { RuleRef } from "../../lib/status/events.ts";
import { engineComplete, executorComplete, initialState, refresh, scanOlder, type ScannerIo, type ScannerState } from "../../lib/status/ruleScanner.ts";
import { mapStatus, type RuleStatus } from "../../lib/status/mapStatus.ts";
import { LASNA_CHAIN_ID } from "../../lib/chains.ts";
import { amountTokens } from "../../lib/status/amountTokens.ts";
import { TESTNET_REGISTRY } from "@alkawari/core";

export const REFRESH_MS = 20_000;

const io: ScannerIo = {
  source: logSource,
  latest: async (chainId) => {
    const block = await publicClient(chainId).getBlock({ blockTag: "latest" });
    return { number: block.number, timestamp: block.timestamp };
  },
  timeOf: async (chainId, block) => (await publicClient(chainId).getBlock({ blockNumber: block })).timestamp,
};

export interface RuleStatusView {
  readonly scanner: ScannerState | null;
  readonly status: RuleStatus | null;
  readonly stale: boolean;
  readonly error: string | null;
  readonly busy: boolean;
  readonly lastReadAt: Date | null;
  readonly loadOlder: () => void;
  readonly reload: () => void;
}

export function toStatus(state: ScannerState): RuleStatus {
  return mapStatus(
    {
      events: state.events,
      executorScan: { ok: state.executor.ok && state.executor.scannedTo !== null, complete: executorComplete(state) },
      engineScan: state.engine === null ? null : { ok: state.engine.ok && state.engine.scannedTo !== null, complete: engineComplete(state) },
      latestTimestamp: state.latestTimestamp,
    },
    LASNA_CHAIN_ID,
    amountTokens(state.events, state.ref.chainId, TESTNET_REGISTRY),
  );
}

export function useRuleStatus(ref: RuleRef | null, fromHint: bigint | null): RuleStatusView {
  const [scanner, setScanner] = useState<ScannerState | null>(null);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [lastReadAt, setLastReadAt] = useState<Date | null>(null);
  const current = useRef<ScannerState | null>(null);
  const inFlight = useRef(false);

  const run = useCallback(async (step: (state: ScannerState) => Promise<ScannerState>) => {
    if (ref === null || inFlight.current) return;
    const base = current.current ?? initialState(ref, fromHint);
    inFlight.current = true;
    setBusy(true);
    try {
      const next = await step(base);
      current.current = next;
      setScanner(next);
      setStale(false);
      setError(null);
      setLastReadAt(new Date());
    } catch (caught) {
      setStale(current.current !== null);
      setError(caught instanceof Error ? caught.message.split("\n")[0] ?? "read failed" : "read failed");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }, [ref, fromHint]);

  useEffect(() => {
    current.current = null;
    void run((state) => refresh(io, state));
    const timer = setInterval(() => { void run((state) => refresh(io, state)); }, REFRESH_MS);
    return () => { clearInterval(timer); };
  }, [run]);

  return {
    scanner,
    status: scanner === null ? null : toStatus(scanner),
    stale,
    error,
    busy,
    lastReadAt,
    loadOlder: () => { void run((state) => scanOlder(io, state)); },
    reload: () => { void run((state) => refresh(io, state)); },
  };
}
