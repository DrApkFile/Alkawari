import { z } from "zod";
import { claimCode, unlinkChat } from "./link.ts";
import { shortWallet } from "./linkMessage.ts";
import type { Sql } from "./sql.ts";

const updateSchema = z.object({
  update_id: z.number().int(),
  message: z.object({
    chat: z.object({ id: z.number().int(), type: z.string() }).loose(),
    text: z.string().optional(),
  }).loose().optional(),
}).loose();

export interface WebhookReply {
  readonly method: "sendMessage";
  readonly chat_id: number;
  readonly text: string;
  readonly link_preview_options: { readonly is_disabled: true };
}

export const BOT_TEXT = {
  linked: (wallet: string) => `Linked to ${shortWallet(wallet)}. Send /stop to unlink.`,
  badCode: "This link code is not valid any more: it expired, was already used, or was never signed. Start again from the Alkawari app. Nothing was linked.",
  noCode: "Open the Alkawari app and tap \"Get alerts on Telegram\" to link a wallet.",
  stopped: "Unlinked. This chat gets no more Alkawari alerts.",
  nothingToStop: "No wallet is linked to this chat. Nothing changed.",
  privateOnly: "Alkawari alerts can only be linked in a private chat with this bot. Nothing was linked.",
  help: "This bot only sends Alkawari rule alerts. Send /stop to unlink. Alerts link only to sepolia.basescan.org or sepolia.uniscan.xyz; any other link did not come from Alkawari.",
} as const;

function reply(chatId: number, text: string): WebhookReply {
  return { method: "sendMessage", chat_id: chatId, text, link_preview_options: { is_disabled: true } };
}

export async function handleUpdate(sql: Sql, body: unknown, nowSeconds: number): Promise<WebhookReply | null> {
  const parsed = updateSchema.safeParse(body);
  const message = parsed.success ? parsed.data.message : undefined;
  if (message?.text === undefined) return null;
  const chatId = message.chat.id;
  const [command = "", argument] = message.text.trim().split(/\s+/);
  const name = command.split("@")[0];
  if (name === "/start") {
    if (message.chat.type !== "private") return reply(chatId, BOT_TEXT.privateOnly);
    if (argument === undefined) return reply(chatId, BOT_TEXT.noCode);
    const wallet = await claimCode(sql, argument, chatId, nowSeconds);
    return reply(chatId, wallet === null ? BOT_TEXT.badCode : BOT_TEXT.linked(wallet));
  }
  if (name === "/stop") return reply(chatId, (await unlinkChat(sql, chatId)) > 0 ? BOT_TEXT.stopped : BOT_TEXT.nothingToStop);
  return reply(chatId, BOT_TEXT.help);
}
