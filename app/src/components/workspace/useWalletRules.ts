"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Address } from "viem";
import { discoverNext, initialDiscovery, type DiscoveryState } from "../../lib/discovery.ts";
import { discoveryIo, discoveryTargets } from "../../lib/discoveryLive.ts";
import { RULES_CHANGED } from "../../lib/myRules.ts";

export function useWalletRules(owner: Address | null) {
  const [previous, setPrevious] = useState(false);
  const [state, setState] = useState<DiscoveryState | null>(null);
  const [busy, setBusy] = useState(false);
  const current = useRef<DiscoveryState | null>(null);
  const generation = useRef(0);
  const inFlight = useRef(false);

  const read = useCallback(async (reset: boolean) => {
    if (owner === null || inFlight.current) return;
    const version = generation.current;
    const base = reset || current.current === null ? initialDiscovery(owner, discoveryTargets(previous)) : current.current;
    inFlight.current = true;
    setBusy(true);
    try {
      const result = await discoverNext(discoveryIo, base);
      if (version === generation.current) {
        current.current = result;
        setState(result);
      }
    } finally {
      if (version === generation.current) {
        inFlight.current = false;
        setBusy(false);
      }
    }
  }, [owner, previous]);

  useEffect(() => {
    generation.current += 1;
    current.current = null;
    inFlight.current = false;
    setState(null);
    setBusy(false);
    void read(true);
    const changed = () => { void read(true); };
    window.addEventListener(RULES_CHANGED, changed);
    return () => {
      generation.current += 1;
      window.removeEventListener(RULES_CHANGED, changed);
    };
  }, [read]);

  const visible = owner !== null && state?.owner.toLowerCase() === owner.toLowerCase() ? state : null;
  return { state: visible, busy, previous, setPrevious, refresh: () => { void read(true); }, older: () => { void read(false); } };
}
