import { handlePlan } from "../../../lib/server/planRoute.ts";
import { liveDeps } from "../../../lib/server/liveDeps.ts";

export async function POST(request: Request): Promise<Response> {
  const body: unknown = await request.json().catch((error: unknown) => ({ unreadableBody: String(error) }));
  const reply = await handlePlan(body, liveDeps());
  return Response.json(reply.body, { status: reply.httpStatus });
}
