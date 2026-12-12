"use client";

import { useEffect, useState } from "react";
import { cn } from "cn";
import { api, fmtDate, inr } from "@/lib/client";
import type { PayOptions } from "@/lib/options";

/** "Get paid now?": compare the owner's options for this invoice, in rupees and days. */
export function OptionsPanel({ invoiceId, version }: { invoiceId: string; version?: number }) {
  const [rate, setRate] = useState(10);
  const [data, setData] = useState<(PayOptions & { paid?: undefined }) | { paid: true } | null>(null);

  useEffect(() => {
    const c = new AbortController();
    api<PayOptions | { paid: true }>(`/api/invoices/${invoiceId}/options?treds_rate=${rate}`, { signal: c.signal })
      .then(setData)
      .catch(() => {});
    return () => c.abort();
  }, [invoiceId, rate, version]);

  if (!data || "paid" in data) return null;
  const hasTreds = data.options.some((o) => o.id === "treds");

  return (
    <div className="rounded-2xl border border-border bg-surface p-5 md:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[15px] font-medium text-ink">Get paid now?</h3>
        <span className="text-[12px] text-ink-soft figures">{inr(data.principal)} principal · {inr(data.interest_so_far)} interest so far</span>
      </div>
      <p className="mt-1 text-[13px] text-ink-soft">Your options for this invoice, in rupees and days. Worth today adjusts each amount for when it arrives.</p>
      <ul className="mt-4 space-y-2.5">
        {data.options.map((o) => (
          <li key={o.id} className={cn("rounded-xl border p-3.5", o.id === data.suggestion ? "border-stamp/50 bg-stamp/[0.05]" : "border-border")}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-[14px] font-medium text-ink">
                {o.title}
                {o.id === data.suggestion && <span className="ml-2 rounded-full bg-stamp/10 px-2 py-0.5 text-[11px] font-medium text-stamp">Best on these numbers</span>}
              </p>
              <p className="text-[14px] text-ink figures">{inr(o.cash)}</p>
            </div>
            <p className="mt-1 text-[12px] text-ink-soft figures">
              by {fmtDate(o.on)} ({o.days} days) · worth today {inr(o.worth_today)}
              {o.likelihood !== null ? ` · likely ${Math.round(o.likelihood * 100)}%` : ""}
              {o.gives_up > 0 ? ` · gives up ${inr(o.gives_up)}` : ""}
            </p>
            <ul className="mt-1.5 space-y-0.5 text-[12px] leading-[1.45] text-ink-soft">
              {o.notes.map((n) => <li key={n}>· {n}</li>)}
            </ul>
          </li>
        ))}
      </ul>
      {hasTreds && (
        <label className="mt-3 flex items-center gap-3 text-[12px] text-ink-soft">
          TReDS rate
          <input type="range" min={6} max={18} step={0.5} value={rate} onChange={(e) => setRate(Number(e.target.value))} className="flex-1" aria-label="TReDS discount rate" />
          <span className="w-12 text-right text-ink figures">{rate}%</span>
        </label>
      )}
      <p className="mt-3 text-[12px] text-ink-soft">{data.caveat}</p>
    </div>
  );
}
