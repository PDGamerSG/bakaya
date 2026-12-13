"use client";

import { useState } from "react";
import { TDS_KINDS, tdsLabel, type TdsKind } from "@/lib/tds";
import { Link2, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { api, fmtDate, inr } from "@/lib/client";
import { addDays } from "@/lib/legal";
import { ActionButton, Chip, fieldClass } from "./section";
import type { InvoiceDetail } from "./types";

type RunFn = <T>(key: string, fn: () => Promise<T>, success?: string | ((r: T) => string | null)) => Promise<T | undefined>;

/** Payments panel: record a payment, agree an instalment plan, create a Razorpay test link. */
export function Payments({ d, busy, run }: { d: InvoiceDetail; busy: string | null; run: RunFn }) {
  const inv = d.invoice;
  const open = inv.status !== "paid";
  const [amount, setAmount] = useState("");
  const [tdsAmount, setTdsAmount] = useState("");
  const [tdsKind, setTdsKind] = useState<TdsKind>("goods");
  const [planOpen, setPlanOpen] = useState(false);
  const [created, setCreated] = useState<{ balance: number; url: string } | null>(null);
  const link = inv.gateway_link_url ?? (created?.balance === inv.balance ? created.url : null);

  const record = async () => {
    const n = amount.trim() ? Number(amount) : null;
    if (n !== null && (!Number.isFinite(n) || n <= 0)) return toast.error("Enter an amount above zero, or leave it empty for the full balance.");
    const t = tdsAmount.trim() ? Number(tdsAmount) : null;
    if (t !== null && (!Number.isFinite(t) || t <= 0)) return toast.error("Enter the TDS amount above zero, or leave it empty.");
    const r = await run(
      "paid",
      () => api(`/api/invoices/${inv.id}/paid`, { body: { amount: n, tds: t ? { amount: t, kind: tdsKind } : null } }),
      n && n + (t ?? 0) < inv.balance ? `Part payment of ${inr(n)} recorded${t ? ` with ${inr(t)} TDS` : ""}` : `Marked as paid${t ? `, ${inr(t)} as TDS` : ""}. The ladder has stopped.`,
    );
    if (r) {
      setAmount("");
      setTdsAmount("");
    }
  };

  const createLink = async () => {
    const r = await run<{ short_url: string; reused: boolean }>(
      "link",
      () =>
        api<{ short_url: string; reused: boolean }>(`/api/invoices/${inv.id}/payment-link`, { body: {} }).catch((e: Error & { status?: number }) => {
          if (e.status === 503) throw new Error("Razorpay keys are not set on this server. Use the UPI link on the pay page.");
          throw e;
        }),
      (r) => (r.reused ? "Using the existing Razorpay link" : "Razorpay test link created"),
    );
    if (r) setCreated({ balance: inv.balance, url: r.short_url });
  };

  return (
    <div className="space-y-5 rounded-2xl border border-border bg-surface p-5 md:p-6">
      <div>
        <h3 className="text-[15px] font-medium text-ink">Payments</h3>
        <dl className="mt-3 space-y-2 text-[14px] figures">
          <Row label="Invoice total" value={inr(inv.total)} />
          <Row label="Received" value={inr(inv.amount_paid)} />
          {!!inv.credited && <Row label="Credited" value={inr(inv.credited)} />}
          <Row label="Balance" value={inr(inv.balance)} strong />
        </dl>
        {inv.payments.length > 0 && (
          <ul className="mt-3 space-y-1.5 border-t border-border pt-3 text-[13px] text-ink-soft figures">
            {inv.payments.map((p, i) => (
              <li key={i} className="flex justify-between gap-2">
                <span>
                  {fmtDate(p.date)} · {p.method === "tds" ? tdsLabel(p.reference) : p.method?.replace(/_/g, " ") ?? "payment"}
                </span>
                <span className="text-ink">{inr(p.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {open && (
        <div className="border-t border-border pt-5">
          <label htmlFor="pay-amount" className="text-[13px] text-ink-soft">
            Record money you received outside the link
          </label>
          <div className="mt-1.5 flex gap-2">
            <input
              id="pay-amount"
              type="number"
              inputMode="decimal"
              min={1}
              placeholder={`Full balance, ${inr(inv.balance)}`}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className={fieldClass}
            />
            <ActionButton tone="stamp" busy={busy === "paid"} onClick={record}>
              Record
            </ActionButton>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-ink-soft">
            <label htmlFor="pay-tds">Buyer deducted TDS</label>
            <input id="pay-tds" type="number" inputMode="decimal" min={0} placeholder="₹0" value={tdsAmount} onChange={(e) => setTdsAmount(e.target.value)} className={cn(fieldClass, "w-28")} />
            <select aria-label="TDS type" value={tdsKind} onChange={(e) => setTdsKind(e.target.value as TdsKind)} className="rounded-lg border border-border bg-surface px-2 py-1.5 text-[13px] text-ink">
              {TDS_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label} ({k.pct}%)</option>)}
            </select>
          </div>
          <p className="mt-1 text-[12px] text-ink-soft">TDS settles that part of the invoice: no reminders or interest on it. Check the certificate in Form 26AS / AIS.</p>
        </div>
      )}

      {inv.proposal && !inv.plan?.length && (
        <div className="rounded-xl border border-carbon/20 bg-carbon/[0.04] px-3.5 py-3 text-[13px]">
          <p className="font-medium text-ink">Plan offered to the buyer, waiting for a yes</p>
          <p className="mt-1 text-ink-soft">
            {inv.proposal.instalments.map((x) => `${inr(x.amount)} on ${fmtDate(x.date)}`).join(" · ")}
          </p>
          {inv.proposal.clamped.length > 0 && <p className="mt-1 text-[12px] text-ink-soft">Kept inside your limits: {inv.proposal.clamped.join("; ")}.</p>}
        </div>
      )}
      {open && (
        <div className="border-t border-border pt-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[14px] font-medium text-ink">Instalment plan</p>
            {!planOpen && (
              <button type="button" onClick={() => setPlanOpen(true)} className="text-[13px] font-medium text-carbon underline-offset-4 hover:underline">
                {inv.plan?.length ? "Change plan" : "Agree a plan"}
              </button>
            )}
          </div>
          {inv.mandate?.status === "active" && !planOpen && (
            <p className="mt-1.5 text-[12px] text-stamp">UPI AutoPay is on (test mode): each instalment is debited on its date after a notice the day before.</p>
          )}
          {inv.plan?.length && !planOpen ? (
            <ol className="mt-2 space-y-1 text-[13px] figures">
              {inv.plan.map((p, i) => (
                <li key={i} className={cn("flex justify-between gap-2", p.broken ? "text-danger" : "text-ink")}>
                  <span>
                    {i + 1}. by {fmtDate(p.date)} {p.broken && <Chip tone="khata">Missed</Chip>}
                  </span>
                  <span>{inr(p.amount)}</span>
                </li>
              ))}
            </ol>
          ) : !planOpen ? (
            <p className="mt-1 text-[13px] text-ink-soft">Split the balance into up to 6 dated parts. A missed part restarts the reminders.</p>
          ) : null}
          {planOpen && <PlanEditor d={d} busy={busy === "plan"} run={run} onDone={() => setPlanOpen(false)} />}
        </div>
      )}

      {open && (
        <div className="border-t border-border pt-5">
          <p className="text-[14px] font-medium text-ink">Razorpay link (test mode)</p>
          {link ? (
            <a href={link} target="_blank" rel="noopener noreferrer" className="mt-1 block truncate text-[13px] text-carbon underline-offset-4 hover:underline">
              {link}
            </a>
          ) : (
            <p className="mt-1 text-[13px] text-ink-soft">Optional. The UPI link on the pay page already works.</p>
          )}
          {!link && (
            <ActionButton tone="ghost" className="mt-2" busy={busy === "link"} onClick={createLink}>
              <Link2 aria-hidden /> Create Razorpay link
            </ActionButton>
          )}
        </div>
      )}
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className={strong ? "text-ink" : "text-ink-soft"}>{label}</dt>
      <dd className={strong ? "font-medium text-ink" : "text-ink"}>{value}</dd>
    </div>
  );
}

function PlanEditor({ d, busy, run, onDone }: { d: InvoiceDetail; busy: boolean; run: RunFn; onDone: () => void }) {
  const bal = d.invoice.balance;
  const half = Math.round(bal / 2);
  const [rows, setRows] = useState<{ amount: string; date: string }[]>(
    d.invoice.plan?.length
      ? d.invoice.plan.map((p) => ({ amount: String(p.amount), date: p.date }))
      : [
          { amount: String(half), date: addDays(d.today, 7) },
          { amount: String(Math.round((bal - half) * 100) / 100), date: addDays(d.today, 21) },
        ],
  );
  const sum = rows.reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const diff = Math.round((bal - sum) * 100) / 100;

  const set = (i: number, k: "amount" | "date", v: string) => setRows((xs) => xs.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

  const save = async () => {
    const r = await run(
      "plan",
      () => api(`/api/invoices/${d.invoice.id}/plan`, { body: { instalments: rows.map((x) => ({ amount: Number(x.amount), date: x.date })) } }),
      "Plan agreed. The invoice is marked promised.",
    );
    if (r) onDone();
  };

  return (
    <div className="mt-2 space-y-2">
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2">
          <label className="sr-only" htmlFor={`plan-amt-${i}`}>
            Instalment {i + 1} amount
          </label>
          <input id={`plan-amt-${i}`} type="number" min={1} value={r.amount} onChange={(e) => set(i, "amount", e.target.value)} className={fieldClass} />
          <label className="sr-only" htmlFor={`plan-date-${i}`}>
            Instalment {i + 1} date
          </label>
          <input id={`plan-date-${i}`} type="date" min={d.today} value={r.date} onChange={(e) => set(i, "date", e.target.value)} className={fieldClass} />
          <button
            type="button"
            aria-label={`Remove instalment ${i + 1}`}
            disabled={rows.length === 1}
            onClick={() => setRows((xs) => xs.filter((_, j) => j !== i))}
            className="flex size-10 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-paper-2 hover:text-ink disabled:opacity-30"
          >
            <X className="size-4" />
          </button>
        </div>
      ))}
      <div className="flex items-center justify-between text-[13px] figures">
        <button
          type="button"
          disabled={rows.length >= 6}
          onClick={() => setRows((xs) => [...xs, { amount: diff > 0 ? String(diff) : "", date: addDays(xs.at(-1)?.date ?? d.today, 14) }])}
          className="inline-flex items-center gap-1 font-medium text-carbon disabled:opacity-40"
        >
          <Plus className="size-3.5" aria-hidden /> Add a part
        </button>
        <span className={diff === 0 ? "text-stamp" : "text-danger"}>
          {diff === 0 ? "Adds up to the balance" : diff > 0 ? `${inr(diff, 2)} left to place` : `${inr(-diff, 2)} over the balance`}
        </span>
      </div>
      <div className="flex flex-wrap gap-2 pt-1">
        <ActionButton busy={busy} disabled={diff !== 0 || rows.some((r) => !r.date || !(Number(r.amount) > 0))} onClick={save}>
          Save plan
        </ActionButton>
        <ActionButton tone="ghost" onClick={onDone}>
          Cancel
        </ActionButton>
      </div>
    </div>
  );
}
