import { SECONDS_PER_DAY } from "../solidity.ts";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const SECONDS_PER_HOUR = 3600n;
const SECONDS_PER_MINUTE = 60n;
const DAYS_PER_ERA = 146_097n;
const YEARS_PER_ERA = 400n;
const UNIX_EPOCH_SHIFT_DAYS = 719_468n;
const PERCENT_DECIMALS_IN_BPS = 2;

function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function formatUnits(value: bigint, decimals: number): string {
  const unit = 10n ** BigInt(decimals);
  const whole = groupThousands((value / unit).toString());
  const fraction = (value % unit).toString().padStart(decimals, "0").replace(/0+$/, "");
  return fraction.length === 0 ? whole : `${whole}.${fraction}`;
}

export function formatPercent(bps: number): string {
  return `${formatUnits(BigInt(bps), PERCENT_DECIMALS_IN_BPS)}%`;
}

interface Interval {
  readonly count: bigint;
  readonly unit: string;
}

function largestUnit(seconds: bigint): Interval {
  if (seconds % SECONDS_PER_DAY === 0n) return { count: seconds / SECONDS_PER_DAY, unit: "day" };
  if (seconds % SECONDS_PER_HOUR === 0n) return { count: seconds / SECONDS_PER_HOUR, unit: "hour" };
  if (seconds % SECONDS_PER_MINUTE === 0n) return { count: seconds / SECONDS_PER_MINUTE, unit: "minute" };
  return { count: seconds, unit: "second" };
}

export function formatInterval(seconds: bigint): string {
  const { count, unit } = largestUnit(seconds);
  return count === 1n ? `1 ${unit}` : `${groupThousands(count.toString())} ${unit}s`;
}

export function formatEvery(seconds: bigint): string {
  const { count, unit } = largestUnit(seconds);
  return count === 1n ? `every ${unit}` : `every ${formatInterval(seconds)}`;
}

function civilFromDays(daysSinceEpoch: bigint): { year: bigint; month: number; day: bigint } {
  const shifted = daysSinceEpoch + UNIX_EPOCH_SHIFT_DAYS;
  const era = shifted / DAYS_PER_ERA;
  const dayOfEra = shifted - era * DAYS_PER_ERA;
  const yearOfEra = (dayOfEra - dayOfEra / 1460n + dayOfEra / 36_524n - dayOfEra / (DAYS_PER_ERA - 1n)) / 365n;
  const dayOfYear = dayOfEra - (365n * yearOfEra + yearOfEra / 4n - yearOfEra / 100n);
  const monthIndex = (5n * dayOfYear + 2n) / 153n;
  const day = dayOfYear - (153n * monthIndex + 2n) / 5n + 1n;
  const month = monthIndex < 10n ? monthIndex + 3n : monthIndex - 9n;
  const year = yearOfEra + era * YEARS_PER_ERA + (month <= 2n ? 1n : 0n);
  return { year, month: Number(month), day };
}

function twoDigits(value: bigint): string {
  return value.toString().padStart(2, "0");
}

export function formatUtc(timestamp: bigint): string {
  const { year, month, day } = civilFromDays(timestamp / SECONDS_PER_DAY);
  const secondOfDay = timestamp % SECONDS_PER_DAY;
  const hours = twoDigits(secondOfDay / SECONDS_PER_HOUR);
  const minutes = twoDigits((secondOfDay % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  const monthName = MONTHS[month - 1];
  if (monthName === undefined) throw new RangeError(`month ${month} out of range`);
  return `${day} ${monthName} ${year}, ${hours}:${minutes} UTC`;
}
