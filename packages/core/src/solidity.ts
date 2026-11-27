import type { Address } from "viem";

const maxUint = (bits: bigint): bigint => (1n << bits) - 1n;

export const UINT16_MAX = maxUint(16n);
export const UINT32_MAX = maxUint(32n);
export const UINT64_MAX = maxUint(64n);
export const UINT256_MAX = maxUint(256n);
export const SECONDS_PER_DAY = 86_400n;
export const ZERO_ADDRESS: Address = "0x0000000000000000000000000000000000000000";
