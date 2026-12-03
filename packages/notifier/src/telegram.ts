import { z } from "zod";
import { redact } from "./config.ts";

export const TELEGRAM_API = "https://api.telegram.org";

export interface Update {
  readonly updateId: number;
  readonly chatId: number | null;
  readonly text: string | null;
}

export type SendResult =
  | { readonly kind: "sent"; readonly messageId: number }
  | { readonly kind: "retry_after"; readonly seconds: number }
  | { readonly kind: "failed"; readonly error: string; readonly status: number | null };

export interface TelegramApi {
  readonly getUpdates: (offset: number | null, timeoutSeconds: number) => Promise<readonly Update[]>;
  readonly sendMessage: (chatId: number, text: string) => Promise<SendResult>;
}

export type FetchLike = (url: string, init: { readonly method: "POST"; readonly headers: Record<string, string>; readonly body: string }) => Promise<{ readonly status: number; readonly json: () => Promise<unknown> }>;

const updatesSchema = z.object({
  ok: z.literal(true),
  result: z.array(z.object({
    update_id: z.number().int(),
    message: z.object({ chat: z.object({ id: z.number().int() }).loose(), text: z.string().optional() }).loose().optional(),
  }).loose()),
}).loose();

const sendSchema = z.object({
  ok: z.boolean(),
  result: z.object({ message_id: z.number().int() }).loose().optional(),
  description: z.string().optional(),
  parameters: z.object({ retry_after: z.number().int().optional() }).loose().optional(),
}).loose();

export function telegramApi(token: string, fetcher: FetchLike): TelegramApi {
  type Reply = { readonly ok: true; readonly status: number; readonly json: unknown } | { readonly ok: false; readonly error: string };
  const call = async (method: string, body: unknown): Promise<Reply> => {
    try {
      const response = await fetcher(`${TELEGRAM_API}/bot${token}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      return { ok: true, status: response.status, json: await response.json() };
    } catch (error) {
      return { ok: false, error: redact(`Telegram ${method} failed: ${error instanceof Error ? error.message : String(error)}`, token) };
    }
  };
  return {
    getUpdates: async (offset, timeoutSeconds) => {
      const reply = await call("getUpdates", { offset: offset ?? undefined, timeout: timeoutSeconds, allowed_updates: ["message"] });
      if (!reply.ok) throw new Error(reply.error);
      const parsed = updatesSchema.safeParse(reply.json);
      if (!parsed.success) throw new Error(`Telegram getUpdates answered HTTP ${reply.status} without a list of updates`);
      return parsed.data.result.map((update) => ({ updateId: update.update_id, chatId: update.message?.chat.id ?? null, text: update.message?.text ?? null }));
    },
    sendMessage: async (chatId, text) => {
      const reply = await call("sendMessage", { chat_id: chatId, text, link_preview_options: { is_disabled: true } });
      if (!reply.ok) return { kind: "failed", error: reply.error, status: null };
      const parsed = sendSchema.safeParse(reply.json);
      if (!parsed.success) return { kind: "failed", error: `Telegram sendMessage answered HTTP ${reply.status} with an unknown body`, status: reply.status };
      if (parsed.data.ok && parsed.data.result !== undefined) return { kind: "sent", messageId: parsed.data.result.message_id };
      const retry = parsed.data.parameters?.retry_after;
      if (reply.status === 429 && retry !== undefined) return { kind: "retry_after", seconds: retry };
      return { kind: "failed", error: redact(`Telegram refused the message: HTTP ${reply.status} ${parsed.data.description ?? ""}`.trim(), token), status: reply.status };
    },
  };
}
