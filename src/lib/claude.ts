import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";
import { q } from "./db";
import { id } from "./util";

/** Model per job (PROJECT_PLAN.md §6). */
export const MODELS = {
  extract: process.env.EXTRACT_MODEL || "claude-haiku-5-5", // extraction, reply classification, reminder wording
  agent: "claude-sonnet-5-5", // live voice call turns
  legal: "claude-opus-5-5", // demand letter
} as const;

// USD per 1M tokens (input, output), Anthropic first-party list prices.
const PRICE: Record<string, [number, number]> = {
  "claude-haiku-5-5": [0.1, 0.5],
  "claude-sonnet-5-5": [2, 10],
  "claude-opus-5-5": [4, 20],
};

const PRUNE_BASE = "https://api.withprune.com";

type Conn = { client: Anthropic; gateway: "prune" | "direct" };

function connections(): Conn[] {
  const out: Conn[] = [];
  const prune = process.env.PRUNE_API_KEY;
  const direct = process.env.ANTHROPIC_API_KEY;
  if (prune) {
    // Prune holds the Anthropic provider key in its vault; we send only the Prune key.
    out.push({
      gateway: "prune",
      client: new Anthropic({
        apiKey: prune,
        baseURL: PRUNE_BASE,
        defaultHeaders: { Authorization: `Bearer ${prune}`, "X-Prune-Key": prune },
        maxRetries: 1,
        timeout: 60_000,
      }),
    });
  }
  if (direct) {
    out.push({ gateway: "direct", client: new Anthropic({ apiKey: direct, baseURL: "https://api.anthropic.com", maxRetries: 2, timeout: 90_000 }) });
  }
  return out;
}

export function claudeEnabled(): boolean {
  return Boolean(process.env.PRUNE_API_KEY || process.env.ANTHROPIC_API_KEY);
}
export function gatewayName(): string {
  return process.env.PRUNE_API_KEY ? "prune" : process.env.ANTHROPIC_API_KEY ? "direct" : "none";
}

type Ctx = { feature: string; businessId: string; invoiceId?: string | null; runId?: string };
type Effort = "low" | "medium" | "high";

async function record(ctx: Ctx, model: string, gateway: string, usage: Anthropic.Usage | undefined, receipt: unknown) {
  const inTok = (usage?.input_tokens ?? 0) + (usage?.cache_creation_input_tokens ?? 0) + (usage?.cache_read_input_tokens ?? 0);
  const outTok = usage?.output_tokens ?? 0;
  const [pi, po] = PRICE[model] ?? [0, 0];
  const cost = (inTok * pi + outTok * po) / 1_000_000;
  await q(
    `INSERT INTO ai_events (id,business_id,invoice_id,feature,provider,model,input_tokens,output_tokens,cost_usd,via_gateway,receipt)
     VALUES ($1,$2,$3,$4,'anthropic',$5,$6,$7,$8,$9,$10)`,
    [id("ai"), ctx.businessId, ctx.invoiceId ?? null, ctx.feature, model, inTok, outTok, cost, gateway, receipt ? JSON.stringify(receipt) : null],
  );
}

function headersFor(ctx: Ctx, gateway: string): Record<string, string> | undefined {
  if (gateway !== "prune") return undefined;
  const h: Record<string, string> = {
    "X-Prune-Customer-Id": ctx.businessId,
    "X-Prune-Feature-Id": ctx.feature,
    "X-Prune-Workload": "bakaya-receivables",
  };
  if (ctx.invoiceId) h["X-Prune-Run-Id"] = ctx.runId ?? ctx.invoiceId;
  if (process.env.PRUNE_RUN_BUDGET_USD) h["X-Prune-Run-Budget-Usd"] = process.env.PRUNE_RUN_BUDGET_USD;
  return h;
}

/**
 * Structured call: returns parsed JSON matching `schema`, or null when no key is
 * configured, the model refuses, or every connection fails. Callers always have
 * a deterministic fallback, so the product never depends on a model being up.
 */
export async function claudeJson<S extends z.ZodType>(
  ctx: Ctx,
  opts: { model: string; system: string; user: string | Anthropic.ContentBlockParam[]; schema: S; maxTokens?: number; effort?: Effort },
): Promise<z.infer<S> | null> {
  for (const conn of connections()) {
    try {
      const msg = await conn.client.messages.parse(
        {
          model: opts.model,
          max_tokens: opts.maxTokens ?? 4000,
          system: opts.system,
          messages: [{ role: "user", content: opts.user }],
          output_config: { effort: opts.effort ?? "low", format: zodOutputFormat(opts.schema) },
        },
        { headers: headersFor(ctx, conn.gateway) },
      );
      await record(ctx, opts.model, conn.gateway, msg.usage, (msg as unknown as { prune_metadata?: unknown }).prune_metadata);
      if (msg.stop_reason === "refusal" || !msg.parsed_output) continue;
      return msg.parsed_output as z.infer<S>;
    } catch (err) {
      console.error(`[claude:${ctx.feature}] ${conn.gateway} failed:`, err instanceof Anthropic.APIError ? `${err.status} ${err.message}` : err);
    }
  }
  return null;
}

/** Plain text call (long-form drafting). Streams to avoid HTTP timeouts. */
export async function claudeText(
  ctx: Ctx,
  opts: { model: string; system: string; user: string; maxTokens?: number; effort?: Effort; tools?: Anthropic.ToolUnion[]; directOnly?: boolean },
): Promise<string | null> {
  for (const conn of connections().filter((c) => !opts.directOnly || c.gateway === "direct")) {
    try {
      const stream = conn.client.messages.stream(
        {
          model: opts.model,
          max_tokens: opts.maxTokens ?? 8000,
          system: opts.system,
          messages: [{ role: "user", content: opts.user }],
          output_config: { effort: opts.effort ?? "medium" },
          ...(opts.tools ? { tools: opts.tools } : {}),
        },
        { headers: headersFor(ctx, conn.gateway) },
      );
      const msg = await stream.finalMessage();
      await record(ctx, opts.model, conn.gateway, msg.usage, (msg as unknown as { prune_metadata?: unknown }).prune_metadata);
      if (msg.stop_reason === "refusal") continue;
      const text = msg.content
        .filter((b): b is Anthropic.TextBlock => b.type === "text")
        .map((b) => b.text)
        .join("")
        .trim();
      if (text) return text;
    } catch (err) {
      console.error(`[claude:${ctx.feature}] ${conn.gateway} failed:`, err instanceof Anthropic.APIError ? `${err.status} ${err.message}` : err);
    }
  }
  return null;
}
