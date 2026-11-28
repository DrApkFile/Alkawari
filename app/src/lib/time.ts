const MS_PER_SECOND = 1_000;

export function formatChainTime(seconds: bigint): string {
  const date = new Date(Number(seconds) * MS_PER_SECOND);
  return `${date.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}
