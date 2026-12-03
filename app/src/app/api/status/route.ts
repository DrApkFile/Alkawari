import { reportJson, statusReport } from "../../../lib/server/status/live.ts";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const report = await statusReport();
  return new Response(reportJson(report), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
