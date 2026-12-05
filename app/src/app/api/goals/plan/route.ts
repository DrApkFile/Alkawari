import { handleGoalsPlan } from "../../../../lib/server/goalsRoute.ts";
import { liveGoalsDeps } from "../../../../lib/server/goalsLive.ts";

export async function POST(request: Request): Promise<Response> {
  const body: unknown = await request.json().catch(() => null);
  const reply = await handleGoalsPlan(body, liveGoalsDeps());
  return Response.json(reply.body, { status: reply.httpStatus });
}
