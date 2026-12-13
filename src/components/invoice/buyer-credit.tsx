"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { handInput } from "@/components/intake/field";
import { api, inr } from "@/lib/client";
import type { networkSignal } from "@/lib/cluster";
import type { CreditCheck } from "@/lib/credit";

type Credit = CreditCheck & { credit_days: number | null; network_signal: ReturnType<typeof networkSignal> };

function verdict(c: Credit) {
  switch (c.verdict) {
    case "stop": return "Pause credit. Ask for full payment upfront.";
    case "ask_advance": return `Ask for a ${c.suggestedAdvancePct}% advance.`;
    case "caution": return "Check before offering more credit.";
    case "ok": return "No credit warning from this ledger.";
  }
}

/** A proposed amount shows just the advice inside the draft invoice form. */
export function BuyerCredit({ buyerId, amount, initialCredit }: { buyerId: string; amount?: number; initialCredit?: Credit }) {
  const [credit, setCredit] = useState<Credit | null>(initialCredit ?? null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const path = `/api/buyers/${encodeURIComponent(buyerId)}/credit`;
  const review = amount !== undefined;

  useEffect(() => {
    if (initialCredit && !review) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api<Credit>(`${path}?amount=${amount ?? 0}`, { signal: controller.signal })
        .then(setCredit)
        .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    }, review ? 250 : 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [path, amount, review, initialCredit]);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (name: string) => form.get(name) === "" ? null : Number(form.get(name));
    setSaving(true);
    try {
      setCredit(await api<Credit>(path, { body: { credit_limit: value("limit"), credit_days: value("days") } }));
      toast.success("Credit terms saved");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const advice = (
    <div role="status" className="rounded-xl bg-paper-2 px-4 py-3 text-[13px] leading-relaxed text-ink-soft">
      {credit ? (
        <>
          <p className={credit.verdict === "stop" ? "font-medium text-danger" : "font-medium text-ink"}>{verdict(credit)}</p>
          <p>{credit.reasons.join(" ")}</p>
          {credit.network_signal && (
            <p className="mt-2 border-t border-border pt-2">
              Pays cluster members about {credit.network_signal.avg_days_late} days late on average, across {credit.network_signal.suppliers} suppliers (consenting members only; not a credit bureau score).
              <span className="mt-1 block text-[12px]">Includes settled invoices and those still overdue.</span>
            </p>
          )}
          {review && credit.headroom != null && (
            <p className="mt-1 figures">
              {credit.headroom < 0 ? "Already over limit by " : "Credit left before this sale · "}
              {inr(Math.abs(credit.headroom), 2)}
            </p>
          )}
        </>
      ) : failed ? "Credit check unavailable. Review the buyer’s balance before sending." : "Checking credit…"}
    </div>
  );
  if (review || !credit) return advice;

  const { limit, headroom, exposure } = credit;
  const remaining = limit && headroom != null ? Math.max(0, headroom / limit) * 100 : 0;
  return (
    <section className="space-y-4 rounded-2xl border border-border bg-surface p-5 text-[13px] text-ink-soft md:p-6">
      <h3 className="text-[15px] font-medium text-ink">Buyer credit</h3>
      <dl className="space-y-1.5 figures">
        <div className="flex justify-between gap-2"><dt>Limit</dt><dd className="text-ink">{limit == null ? "Not set" : inr(limit, 2)}</dd></div>
        <div className="flex justify-between gap-2"><dt>Open balance</dt><dd className="text-ink">{inr(exposure, 2)}</dd></div>
        {headroom != null && (
          <div className="flex justify-between gap-2 font-medium text-ink">
            <dt>{headroom < 0 ? "Over limit" : "Credit left"}</dt><dd>{inr(Math.abs(headroom), 2)}</dd>
          </div>
        )}
      </dl>
      {limit != null && (
        <div aria-hidden className="h-2 overflow-hidden rounded-full bg-paper-2">
          <div className="h-full rounded-full bg-carbon" style={{ width: `${remaining}%` }} />
        </div>
      )}
      {advice}
      <form onSubmit={save} className="space-y-3">
        <fieldset disabled={saving} className="grid grid-cols-2 gap-3">
          <label>Limit (₹)
            <input type="number" name="limit" min="0" step="0.01" defaultValue={limit ?? ""} placeholder="No limit" className={handInput()} />
          </label>
          <label>Credit days
            <input type="number" name="days" min="0" max="45" defaultValue={credit.credit_days ?? ""} placeholder="0–45" className={handInput()} />
          </label>
        </fieldset>
        <p className="text-[12px]">Only enter days agreed in writing, up to 45 from acceptance. Leave a field blank to clear it.</p>
        <button type="submit" disabled={saving} className="h-9 rounded-full bg-ink px-4 font-medium text-white hover:bg-khata-deep disabled:opacity-60">
          {saving ? "Saving…" : "Save credit terms"}
        </button>
      </form>
    </section>
  );
}
