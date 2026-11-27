export const SAVINGS = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed";
export const OWNER = "0x00000000000000000000000000000000000A11cE";
export const SENTENCE = `When I get paid in USDC on Base, send 10% of it to my savings ${SAVINGS} on Base.`;
export const BOOK = [{ label: "mum", address: "0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359" }] as const;

export const PLAN = {
  kind: "plan",
  trigger: { type: "token_received", network: "base", token: "USDC", minAmount: null },
  action: { type: "send_percent", network: "base", token: "USDC", percentBps: 1000, recipient: SAVINGS },
  limits: { perRun: null, perDay: null, expiresInDays: null, maxRuns: null },
} as const;

export const REFUSAL = { kind: "refusal", reason: "NEEDS_SWAP", explanation: "Selling ETH needs a swap." } as const;
