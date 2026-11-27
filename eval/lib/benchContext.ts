export const BENCH_OWNER = "0x00000000000000000000000000000000000A11cE";

export const BENCH_ADDRESS_BOOK = [
  { label: "savings", address: "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed" },
  { label: "mum", address: "0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359" },
] as const;

export const BENCH_CONTEXT = {
  environment: "testnet",
  connectedAddress: BENCH_OWNER,
  addressBook: BENCH_ADDRESS_BOOK,
  note: "Every B set runs with this context: the connected wallet is the eval owner and the address book has two test addresses with no known owner (the same as the dev set).",
} as const;
