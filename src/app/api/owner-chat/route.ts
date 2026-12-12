import { body, json, rateLimit, route } from "@/lib/api";
import { handleOwnerMessage } from "@/lib/owner-chat";
import { OwnerChatBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** The owner's own chat with Bakaya (simulated WhatsApp): sale to draft to invoice, or a question. */
export const POST = route(async (req, { biz }) => {
  rateLimit(req, "owner-chat", 30);
  const input = await body(req, OwnerChatBody);
  return json(await handleOwnerMessage(biz, input.text, input.language ?? null));
});
