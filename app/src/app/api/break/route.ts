import { breakDeps } from "../../../lib/server/breakDeps.ts";
import { handleBreak } from "../../../lib/server/breakRoute.ts";
import { clientKeyFrom } from "../../../lib/server/quota.ts";

export async function POST(request: Request): Promise<Response> {
  const body: unknown = await request.json().catch((error: unknown) => ({ unreadableBody: String(error) }));
  const reply = await handleBreak(body, clientKeyFrom(request.headers), breakDeps());
  return Response.json(reply.body, { status: reply.httpStatus });
}
