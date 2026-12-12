import { z } from "zod";
import { gnaniEnabled, gnaniLlmQuotaOk, gnaniPost } from "./gnani";

export const EVON = "evon-v3.5";

/** Evon is used when Gnani is configured, not switched off, and today's token quota is not spent. */
export function evonEnabled() {
  return gnaniEnabled() && process.env.GNANI_LLM?.toLowerCase() !== "off" && gnaniLlmQuotaOk();
}

type Usage = { prompt_tokens?: number; completion_tokens?: number };
type Completion = { choices?: { message?: { content?: string } }[]; usage?: Usage };
export type EvonEvent = { provider: "gnani"; model: typeof EVON; input: number; output: number; cost: number };

function event(usage: Usage = {}): EvonEvent {
  const input = usage.prompt_tokens ?? 0;
  const output = usage.completion_tokens ?? 0;
  const rate = Number(process.env.GNANI_LLM_USD_PER_1K_TOKENS ?? 0.0002);
  const cost = (input + output) * (Number.isFinite(rate) && rate >= 0 ? rate : 0.0002) / 1000;
  return { provider: "gnani", model: EVON, input, output, cost };
}

// The server supplies the event writer. Keep the request and validation independent of the DB.
export async function evonJson<S extends z.ZodType>({ schema, system, user, ctx, maxTokens = 2000, wording = false }: {
  schema: S; system: string; user: string; maxTokens?: number; wording?: boolean;
  ctx: { record: (event: EvonEvent) => Promise<void> };
}): Promise<z.infer<S> | null> {
  if (!evonEnabled()) return null;
  try {
    const messages = [
      { role: "system", content: `${system}\nReturn only a JSON object matching this schema:\n${JSON.stringify(z.toJSONSchema(schema))}` },
      { role: "user", content: user },
    ];
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await gnaniPost("/v1/chat/completions", {
        model: EVON, messages, max_tokens: maxTokens, reasoning_effort: "none",
        response_format: { type: "json_object" },
        // Discourage loops in free-form Indic text. Keep extraction deterministic.
        ...(wording ? { temperature: 0.3, repetition_penalty: 1.1 } : { temperature: 0 }),
      }, 15_000);
      const json: Completion = await res.json();
      await ctx.record(event(json.usage));
      const raw = json.choices?.[0]?.message?.content;
      if (typeof raw !== "string") return null;
      let value: unknown;
      try { value = JSON.parse(raw); } catch { /* Ask once for a valid object. */ }
      const parsed = schema.safeParse(value);
      if (parsed.success) return parsed.data;
      const errors = parsed.error.issues.slice(0, 8).map((i) => `${i.path.join(".")}: ${i.code}`);
      messages.push({ role: "assistant", content: raw.slice(0, 4000) }, {
        role: "user", content: `Repair the JSON to match the original schema. Errors: ${errors.join(", ")}. Return JSON only.`,
      });
    }
  } catch {
    // Network, provider and validation failures leave the caller's rules available.
  }
  return null;
}
