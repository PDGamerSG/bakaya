import { z } from "zod";

type Usage = { prompt_tokens?: number; completion_tokens?: number };
type Completion = { choices?: { message?: { content?: string } }[]; usage?: Usage };

/**
 * JSON-object call to an OpenAI-compatible chat endpoint, with one repair turn
 * when the reply does not match the schema. Returns null on any failure so the
 * caller can try the next provider or its rules.
 */
export async function chatJson<S extends z.ZodType>({ schema, system, user, send, record }: {
  schema: S; system: string; user: string;
  /** Posts one request body (messages only; the provider adds model and options). */
  send: (messages: { role: string; content: string }[]) => Promise<Response>;
  record: (usage: Usage) => Promise<void>;
}): Promise<z.infer<S> | null> {
  try {
    const messages = [
      { role: "system", content: `${system}\nReturn only a JSON object matching this schema:\n${JSON.stringify(z.toJSONSchema(schema))}` },
      { role: "user", content: user },
    ];
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await send(messages);
      if (!res.ok) return null;
      const json: Completion = await res.json();
      await record(json.usage ?? {});
      const raw = json.choices?.[0]?.message?.content;
      if (typeof raw !== "string") return null;
      let value: unknown;
      try { value = JSON.parse(stripFence(raw)); } catch { /* Ask once for a valid object. */ }
      const parsed = schema.safeParse(value);
      if (parsed.success) return parsed.data;
      const errors = parsed.error.issues.slice(0, 8).map((i) => `${i.path.join(".")}: ${i.code}`);
      messages.push({ role: "assistant", content: raw.slice(0, 4000) }, {
        role: "user", content: `Repair the JSON to match the original schema. Errors: ${errors.join(", ")}. Return JSON only.`,
      });
    }
  } catch {
    // Network, provider and validation failures leave the caller's fallback available.
  }
  return null;
}

/** Some models wrap JSON in a ```json fence even in JSON mode. */
function stripFence(raw: string) {
  const m = raw.trim().match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  return m ? m[1] : raw;
}

export function tokenCost(usage: Usage, envRate: string | undefined, fallback: number) {
  const input = usage.prompt_tokens ?? 0;
  const output = usage.completion_tokens ?? 0;
  const rate = Number(envRate ?? fallback);
  return { input, output, cost: (input + output) * (Number.isFinite(rate) && rate >= 0 ? rate : fallback) / 1000 };
}
