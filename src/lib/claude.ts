import "server-only";
import { redact, restore } from "./redact";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";
import { q } from "./db";
import { id } from "./util";
import { evonJson, type EvonEvent } from "./evon";
import { sarvamJson, type SarvamEvent } from "./sarvam";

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
  // Personal data (phones, emails, UPI IDs, PAN, Aadhaar-like numbers) never leaves for a model.
  const masked = typeof opts.user === "string" ? redact(opts.user) : null;
  for (const conn of connections()) {
    try {
      const msg = await conn.client.messages.parse(
        {
          model: opts.model,
          max_tokens: opts.maxTokens ?? 4000,
          system: opts.system,
          messages: [{ role: "user", content: masked ? masked.text : opts.user }],
          output_config: { effort: opts.effort ?? "low", format: zodOutputFormat(opts.schema) },
        },
        { headers: headersFor(ctx, conn.gateway) },
      );
      await record(ctx, opts.model, conn.gateway, msg.usage, (msg as unknown as { prune_metadata?: unknown }).prune_metadata);
      if (msg.stop_reason === "refusal" || !msg.parsed_output) continue;
      return (masked ? restore(msg.parsed_output, masked.map) : msg.parsed_output) as z.infer<S>;
    } catch (err) {
      console.error(`[claude:${ctx.feature}] ${conn.gateway} failed:`, err instanceof Anthropic.APIError ? `${err.status} ${err.message}` : err);
    }
  }
  return null;
}

/**
 * Structured text jobs: Claude, then Gnani's Evon, then Sarvam's chat model.
 * Images, tools and legal drafting stay separate. A null value means every
 * provider failed and the caller's rules or template answer.
 */
export async function agentJson<S extends z.ZodType>(
  ctx: Ctx,
  opts: { model: string; system: string; user: string; schema: S; maxTokens?: number; effort?: Effort },
): Promise<{ value: z.infer<S> | null; source: "claude" | "evon" | "sarvam" }> {
  const masked = redact(opts.user);
  const first = await claudeJson(ctx, { ...opts, user: masked.text });
  if (first) return { value: restore(first, masked.map), source: "claude" };
  const record = {
    async record(e: EvonEvent | SarvamEvent) {
      await q(
        `INSERT INTO ai_events (id,business_id,invoice_id,feature,provider,model,input_tokens,output_tokens,cost_usd,via_gateway)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'direct')`,
        [id("ai"), ctx.businessId, ctx.invoiceId ?? null, ctx.feature, e.provider, e.model, e.input, e.output, e.cost],
      );
    },
  };
  const job = { ...opts, user: masked.text, wording: ctx.feature.startsWith("reminder."), ctx: record };
  const evon = await evonJson(job);
  if (evon) return { value: restore(evon, masked.map), source: "evon" };
  const sarvam = await sarvamJson(job);
  return { value: sarvam ? restore(sarvam, masked.map) : sarvam, source: "sarvam" };
}

/** Plain text call (long-form drafting). Streams to avoid HTTP timeouts. */
export async function claudeText(
  ctx: Ctx,
  opts: { model: string; system: string; user: string; maxTokens?: number; effort?: Effort; tools?: Anthropic.ToolUnion[]; directOnly?: boolean },
): Promise<string | null> {
  const maskedText = redact(opts.user);
  for (const conn of connections().filter((c) => !opts.directOnly || c.gateway === "direct")) {
    try {
      const stream = conn.client.messages.stream(
        {
          model: opts.model,
          max_tokens: opts.maxTokens ?? 8000,
          system: opts.system,
          messages: [{ role: "user", content: maskedText.text }],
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
      if (text) return restore(text, maskedText.map);
    } catch (err) {
      console.error(`[claude:${ctx.feature}] ${conn.gateway} failed:`, err instanceof Anthropic.APIError ? `${err.status} ${err.message}` : err);
    }
  }
  return null;
}

export type ClientTool = { def: Anthropic.Tool; run: (input: unknown) => Promise<unknown> | unknown };

/**
 * Manual tool loop over client tools the caller defines (read-only in Bakaya).
 * The full assistant content, thinking blocks included, goes back unchanged on
 * every turn. Returns the final text and the calls made, or null when no key is
 * configured, the model refuses, or every connection fails.
 */
export async function claudeTools(
  ctx: Ctx,
  opts: { model: string; system: string; user: string; tools: ClientTool[]; maxTurns?: number; maxTokens?: number; effort?: Effort },
): Promise<{ text: string; calls: { name: string; input: unknown }[] } | null> {
  const byName = new Map(opts.tools.map((t) => [t.def.name, t]));
  for (const conn of connections()) {
    try {
      const messages: Anthropic.MessageParam[] = [{ role: "user", content: redact(opts.user).text }];
      const calls: { name: string; input: unknown }[] = [];
      for (let turn = 0; turn < (opts.maxTurns ?? 5); turn++) {
        const msg = await conn.client.messages.create(
          {
            model: opts.model,
            max_tokens: opts.maxTokens ?? 2000,
            system: opts.system,
            messages,
            tools: opts.tools.map((t) => t.def),
            tool_choice: { type: "auto" },
            output_config: { effort: opts.effort ?? "low" },
          },
          { headers: headersFor(ctx, conn.gateway) },
        );
        await record(ctx, opts.model, conn.gateway, msg.usage, (msg as unknown as { prune_metadata?: unknown }).prune_metadata);
        if (msg.stop_reason === "refusal") break;
        if (msg.stop_reason !== "tool_use") {
          const text = msg.content
            .filter((b): b is Anthropic.TextBlock => b.type === "text")
            .map((b) => b.text)
            .join("")
            .trim();
          return text ? { text, calls } : null;
        }
        messages.push({ role: "assistant", content: msg.content });
        const results: Anthropic.ToolResultBlockParam[] = [];
        for (const block of msg.content) {
          if (block.type !== "tool_use") continue;
          const tool = byName.get(block.name);
          calls.push({ name: block.name, input: block.input });
          let content: string;
          let isError = false;
          try {
            content = tool ? JSON.stringify(await tool.run(block.input)) : JSON.stringify({ error: `unknown tool ${block.name}` });
            isError = !tool;
          } catch (err) {
            content = JSON.stringify({ error: err instanceof Error ? err.message : "tool failed" });
            isError = true;
          }
          results.push({ type: "tool_result", tool_use_id: block.id, content, ...(isError ? { is_error: true } : {}) });
        }
        messages.push({ role: "user", content: results });
      }
    } catch (err) {
      console.error(`[claude:${ctx.feature}] ${conn.gateway} failed:`, err instanceof Anthropic.APIError ? `${err.status} ${err.message}` : err);
    }
  }
  return null;
}
