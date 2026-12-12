import type { z } from "zod";
import { chatJson, tokenCost } from "./chat-json";

/**
 * Sarvam's hosted chat model, the backup for Gnani's Evon. It answers the same
 * structured jobs (voice-note extraction, reminder wording, call turns) when
 * Gnani is down, rate limited or out of its daily quota.
 */
export function sarvamLlmModel() {
  return process.env.SARVAM_LLM_MODEL || "sarvam-105b";
}

export function sarvamLlmEnabled() {
  return Boolean(process.env.SARVAM_API_KEY?.trim()) && process.env.SARVAM_LLM?.toLowerCase() !== "off";
}

export type SarvamEvent = { provider: "sarvam"; model: string; input: number; output: number; cost: number };

export async function sarvamJson<S extends z.ZodType>({ schema, system, user, ctx, maxTokens = 2000, wording = false }: {
  schema: S; system: string; user: string; maxTokens?: number; wording?: boolean;
  ctx: { record: (event: SarvamEvent) => Promise<void> };
}): Promise<z.infer<S> | null> {
  if (!sarvamLlmEnabled()) return null;
  const model = sarvamLlmModel();
  const post = (messages: { role: string; content: string }[]) => fetch("https://api.sarvam.ai/v1/chat/completions", {
    method: "POST",
    headers: { "api-subscription-key": process.env.SARVAM_API_KEY!.trim(), "Content-Type": "application/json" },
    body: JSON.stringify({
      model, messages, max_tokens: maxTokens,
      // null turns reasoning off: faster, and the whole token budget goes to the answer.
      reasoning_effort: null,
      response_format: { type: "json_object" },
      ...(wording ? { temperature: 0.3, frequency_penalty: 0.3 } : { temperature: 0 }),
    }),
    signal: AbortSignal.timeout(25_000), cache: "no-store",
  });
  return chatJson({
    schema, system, user,
    async send(messages) {
      const res = await post(messages);
      if (res.status !== 429) return res;
      // One short wait on a rate limit, then give up so the caller's rules answer.
      await new Promise((r) => setTimeout(r, Math.min(3, Number(res.headers.get("retry-after")) || 1) * 1000));
      return post(messages);
    },
    // No published per-token price is assumed; set SARVAM_LLM_USD_PER_1K_TOKENS for the cost panel.
    record: (usage) => ctx.record({ provider: "sarvam", model, ...tokenCost(usage, process.env.SARVAM_LLM_USD_PER_1K_TOKENS, 0) }),
  });
}
