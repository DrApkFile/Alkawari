import { BREAK_DAILY_CAP, BREAK_GLOBAL_PER_WINDOW, BREAK_GLOBAL_WINDOW_MS, BREAK_IP_PER_DAY, BREAK_IP_PER_WINDOW, BREAK_IP_WINDOW_MS, MS_PER_UTC_DAY } from "./breakLimits.ts";

export interface QuotaLimits {
  readonly ipWindowMs: number;
  readonly ipPerWindow: number;
  readonly ipPerDay: number;
  readonly globalWindowMs: number;
  readonly globalPerWindow: number;
  readonly dailyCap: number;
}

export const BREAK_QUOTA: QuotaLimits = {
  ipWindowMs: BREAK_IP_WINDOW_MS,
  ipPerWindow: BREAK_IP_PER_WINDOW,
  ipPerDay: BREAK_IP_PER_DAY,
  globalWindowMs: BREAK_GLOBAL_WINDOW_MS,
  globalPerWindow: BREAK_GLOBAL_PER_WINDOW,
  dailyCap: BREAK_DAILY_CAP,
};

export type QuotaDecision =
  | { readonly ok: true; readonly usedToday: number; readonly dailyCap: number }
  | { readonly ok: false; readonly kind: "rate_limited"; readonly retryAfterSeconds: number }
  | { readonly ok: false; readonly kind: "daily_cap"; readonly resetsAtMs: number };

export interface Quota {
  readonly take: (clientKey: string, nowMs: number) => QuotaDecision;
  readonly usedToday: (nowMs: number) => number;
}

const MS_PER_SECOND = 1_000;

function retryAfter(times: readonly number[], windowMs: number, nowMs: number): number {
  const oldest = times[0] ?? nowMs;
  return Math.max(1, Math.ceil((oldest + windowMs - nowMs) / MS_PER_SECOND));
}

export function createQuota(limits: QuotaLimits): Quota {
  let day = -1;
  let usedToday = 0;
  let global: number[] = [];
  const perIp = new Map<string, number[]>();
  const perIpToday = new Map<string, number>();
  return {
    usedToday(nowMs) {
      return Math.floor(nowMs / MS_PER_UTC_DAY) === day ? usedToday : 0;
    },
    take(clientKey, nowMs) {
      const today = Math.floor(nowMs / MS_PER_UTC_DAY);
      if (today !== day) {
        day = today;
        usedToday = 0;
        perIpToday.clear();
      }
      const resetsAtMs = (today + 1) * MS_PER_UTC_DAY;
      if (usedToday >= limits.dailyCap) return { ok: false, kind: "daily_cap", resetsAtMs };
      global = global.filter((time) => time > nowMs - limits.globalWindowMs);
      const recent = (perIp.get(clientKey) ?? []).filter((time) => time > nowMs - limits.ipWindowMs);
      perIp.set(clientKey, recent);
      if (recent.length >= limits.ipPerWindow) return { ok: false, kind: "rate_limited", retryAfterSeconds: retryAfter(recent, limits.ipWindowMs, nowMs) };
      if ((perIpToday.get(clientKey) ?? 0) >= limits.ipPerDay) return { ok: false, kind: "rate_limited", retryAfterSeconds: Math.ceil((resetsAtMs - nowMs) / MS_PER_SECOND) };
      if (global.length >= limits.globalPerWindow) return { ok: false, kind: "rate_limited", retryAfterSeconds: retryAfter(global, limits.globalWindowMs, nowMs) };
      usedToday += 1;
      global.push(nowMs);
      recent.push(nowMs);
      perIpToday.set(clientKey, (perIpToday.get(clientKey) ?? 0) + 1);
      return { ok: true, usedToday, dailyCap: limits.dailyCap };
    },
  };
}

export function clientKeyFrom(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded !== undefined && forwarded.length > 0) return forwarded;
  const real = headers.get("x-real-ip")?.trim();
  return real !== undefined && real.length > 0 ? real : "unknown";
}
