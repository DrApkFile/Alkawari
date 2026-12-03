import { z } from "zod";
import { BOT_LIMITS } from "./limits.ts";
import type { Sql } from "./sql.ts";

const countRow = z.object({ count: z.number() });

export async function bucketOf(ip: string, salt: string, windowStart: number): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}|${ip}|${windowStart}`));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function allowStart(sql: Sql, ip: string, salt: string, nowSeconds: number): Promise<boolean> {
  const windowStart = nowSeconds - (nowSeconds % BOT_LIMITS.RATE_WINDOW_SECONDS);
  const bucket = await bucketOf(ip, salt, windowStart);
  const rows = await sql.all(
    "INSERT INTO rate_limits (bucket, window_start, count) VALUES (?, ?, 1) ON CONFLICT (bucket) DO UPDATE SET count = count + 1 RETURNING count",
    [bucket, windowStart],
  );
  const row = rows[0];
  return row !== undefined && countRow.parse(row).count <= BOT_LIMITS.RATE_MAX_STARTS_PER_WINDOW;
}
