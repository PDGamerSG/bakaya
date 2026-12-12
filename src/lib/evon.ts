import type { z } from "zod";
import { chatJson, tokenCost } from "./chat-json";
import { gnaniEnabled, gnaniLlmQuotaOk, gnaniPost, gnaniUp } from "./gnani";

export const EVON = "evon-v3.5";

/** Evon is used when Gnani is configured, not switched off, not in an outage cooldown, and today's token quota is not spent. */
export function evonEnabled() {
  return gnaniEnabled() && process.env.GNANI_LLM?.toLowerCase() !== "off" && gnaniLlmQuotaOk() && gnaniUp();
}

export type EvonEvent = { provider: "gnani"; model: typeof EVON; input: number; output: number; cost: number };

// The server supplies the event writer. Keep the request and validation independent of the DB.
export async function evonJson<S extends z.ZodType>({ schema, system, user, ctx, maxTokens = 2000, wording = false }: {
  schema: S; system: string; user: string; maxTokens?: number; wording?: boolean;
  ctx: { record: (event: EvonEvent) => Promise<void> };
}): Promise<z.infer<S> | null> {
  if (!evonEnabled()) return null;
  return chatJson({
    schema, system, user,
    send: (messages) => gnaniPost("/v1/chat/completions", {
      model: EVON, messages, max_tokens: maxTokens, reasoning_effort: "none",
      response_format: { type: "json_object" },
      // Discourage loops in free-form Indic text. Keep extraction deterministic.
      ...(wording ? { temperature: 0.3, repetition_penalty: 1.1 } : { temperature: 0 }),
    }, 15_000),
    record: (usage) => ctx.record({ provider: "gnani", model: EVON, ...tokenCost(usage, process.env.GNANI_LLM_USD_PER_1K_TOKENS, 0.0002) }),
  });
}
