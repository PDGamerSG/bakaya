"use client";

import { useEffect, useState } from "react";
import { api, fmtDateTime, inr } from "@/lib/client";
import { Chip, Section } from "./section";
import type { AuditRow, InvoiceDetail } from "./types";

const FEATURE: Record<string, string> = {
  extract: "Voice note to invoice",
  reminder: "Reminder wording",
  classify: "Reply reading",
  "call.turn": "Call turn",
  "call.tts": "Call voice",
  tts: "Read aloud",
  letter: "Demand letter",
  stt: "Speech to text",
};

/** AI cost receipts: what recovering this invoice has cost so far. */
export function CostReceipts({ d }: { d: InvoiceDetail }) {
  const c = d.cost;
  return (
    <Section
      title="Cost of recovery"
      note={`Every model call on this invoice, with its tokens and cost. ${c.receipts ? `${c.receipts} carry a Prune gateway receipt.` : ""}`}
      aside={
        <p className="text-right text-[14px] text-ink figures">
          <span className="font-medium">{inr(c.total_inr, 2)}</span>
          <span className="text-ink-soft"> · ${c.total_usd.toFixed(4)}</span>
        </p>
      }
    >
      {c.events.length === 0 ? (
        <p className="text-[14px] text-ink-soft">No model calls yet on this invoice. Fallback templates cost nothing.</p>
      ) : (
        <div tabIndex={0} className="-mx-5 overflow-x-auto px-5 md:-mx-6 md:px-6">
          <table className="w-full min-w-[560px] text-left text-[13px] figures">
            <thead>
              <tr className="border-b border-border text-[12px] text-ink-soft">
                <th className="pb-2 pr-3 font-normal">Step</th>
                <th className="pb-2 pr-3 font-normal">Model</th>
                <th className="pb-2 pr-3 text-right font-normal">Tokens in / out</th>
                <th className="pb-2 pr-3 text-right font-normal">Cost</th>
                <th className="pb-2 font-normal">Route</th>
              </tr>
            </thead>
            <tbody>
              {c.events.map((e, i) => (
                <tr key={i} className="border-b border-border last:border-b-0">
                  <td className="py-3 pr-3 text-ink">
                    {FEATURE[e.feature] ?? e.feature}
                    <span className="block text-[11px] text-ink-soft">{fmtDateTime(e.created_at)}</span>
                  </td>
                  <td className="py-3 pr-3 font-mono text-[12px] text-ink-soft">{e.model}</td>
                  <td className="py-3 pr-3 text-right text-ink">
                    {e.input_tokens || e.output_tokens
                      ? `${e.input_tokens.toLocaleString("en-IN")} / ${e.output_tokens.toLocaleString("en-IN")}`
                      : e.audio_seconds
                        ? `${e.audio_seconds.toFixed(1)}s audio`
                        : e.chars
                          ? `${e.chars} chars`
                          : "–"}
                  </td>
                  <td className="py-3 pr-3 text-right text-ink">${e.cost_usd.toFixed(5)}</td>
                  <td className="py-3">
                    {e.via_gateway && e.via_gateway !== "direct" ? <Chip tone="carbon">{e.via_gateway}</Chip> : <Chip>direct</Chip>}
                    {!!e.receipt && <Chip tone="stamp" className="ml-1">receipt</Chip>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

function describe(a: AuditRow) {
  const det = (a.detail && typeof a.detail === "object" ? a.detail : {}) as Record<string, unknown>;
  const parts = Object.entries(det)
    .filter(([, v]) => v !== null && v !== undefined && typeof v !== "object")
    .slice(0, 4)
    .map(([k, v]) => `${k.replace(/_/g, " ")}: ${String(v)}`);
  return parts.join(" · ");
}

const ACTOR_TONE: Record<string, "neutral" | "carbon" | "khata" | "stamp" | "haldi"> = {
  agent: "carbon",
  owner: "neutral",
  buyer: "haldi",
  system: "neutral",
  webhook: "stamp",
};

/** Append-only log of everything done on this invoice. The same log becomes the packet's annexure. */
export function AuditLog({ d }: { d: InvoiceDetail }) {
  const rows = [...d.audit].reverse();
  const [chain, setChain] = useState<{ ok: boolean; checked: number; broken_at: number | null } | null>(null);
  useEffect(() => {
    api<{ ok: boolean; checked: number; broken_at: number | null }>("/api/audit/verify").then(setChain).catch(() => {});
  }, [d.audit.length]);
  return (
    <Section
      title="Activity log"
      note="Every action, in order. Each entry is hash-chained to the one before, so an edit or deletion shows. This log is attached to the filing packet."
      aside={chain ? <Chip tone={chain.ok ? "stamp" : "khata"}>{chain.ok ? `Chain verified · ${chain.checked} entries` : `Chain broken at entry ${chain.broken_at}`}</Chip> : null}
    >
      {rows.length === 0 ? (
        <p className="text-[14px] text-ink-soft">Nothing logged yet.</p>
      ) : (
        <ol tabIndex={0} aria-label="Invoice records" className="max-h-[460px] divide-y divide-border overflow-y-auto">
          {rows.map((a) => (
            <li key={a.id} className="grid grid-cols-[110px_minmax(0,1fr)] gap-3 py-3 sm:grid-cols-[120px_96px_minmax(0,1fr)]">
              <span className="text-[12px] text-ink-soft figures">{fmtDateTime(a.created_at)}</span>
              <span className="hidden sm:block">
                <Chip tone={ACTOR_TONE[a.actor] ?? "neutral"} className="max-w-full truncate">
                  {a.actor.replace(/_/g, " ")}
                </Chip>
              </span>
              <span className="min-w-0 text-[13px] text-ink">
                <span className="font-mono text-[12px]">{a.action}</span>
                {describe(a) && <span className="block truncate text-[12px] text-ink-soft">{describe(a)}</span>}
              </span>
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}
