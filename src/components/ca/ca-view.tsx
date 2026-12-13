"use client";

import { useCallback, useEffect, useState } from "react";
import { BadgeCheck, Download, ShieldAlert } from "lucide-react";
import { Logo } from "@/components/brand/logo";

type Summary = {
  business: { name: string; gstin: string | null; udyam_no: string | null; city: string | null; state: string | null };
  as_of: string;
  totals: { open: number; overdue: number; interest_accrued: number; interest_received: number; interest_waived: number; credits: number; invoices_open: number };
  debtors: { buyer: string; invoices: number; open: number; overdue: number; interest: number; oldest_days: number }[];
  months: { label: string; invoiced: number; collected: number; receivables_end: number }[];
  chain: { ok: boolean; checked: number };
  notes: { text: string; at: string }[];
  notices: string[];
  tds: { invoice: string; buyer: string; amount: number; date: string; kind: string | null }[];
  gst_on_interest?: { rows: { invoice: string; buyer: string; received_on: string | null; interest: number; gst_rate: number; tax: number }[]; interest: number; tax: number; note: string };
};

const inr = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const prevMonth = (iso: string) => {
  const [y, m] = iso.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 2, 1));
  return d.toISOString().slice(0, 7);
};

/** Read-only page for the owner's chartered accountant. */
export function CaView({ token }: { token: string }) {
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [sent, setSent] = useState(false);

  const load = useCallback(() => {
    fetch(`/api/ca/${token}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? "This link is not valid");
        setData(d);
      })
      .catch((e) => setError(e.message));
  }, [token]);
  useEffect(load, [load]);

  async function sendNote() {
    const r = await fetch(`/api/ca/${token}/note`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: note }) });
    if (r.ok) {
      setNote("");
      setSent(true);
      load();
    }
  }

  if (error) return <main className="mx-auto max-w-xl p-8 text-[15px] text-ink-soft">{error}. Ask the business owner for a new link.</main>;
  if (!data) return <main className="mx-auto max-w-5xl p-8"><div className="h-64 animate-pulse rounded-[20px] bg-paper-2" /></main>;
  const t = data.totals;
  const ex = (q: string) => `/api/ca/${token}/export?${q}`;

  return (
    <div className="min-h-svh">
      <header className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5 md:px-8">
        <Logo />
        <span className="text-[13px] text-ink-soft">Accountant view · read only</span>
      </header>
      <main className="mx-auto max-w-5xl space-y-6 px-5 pb-20 md:px-8">
        <div>
          <p className="eyebrow">Receivables as of {data.as_of}</p>
          <h1 className="mt-2 text-[32px] leading-[1.05] tracking-[-0.04em] text-ink md:text-[40px]">{data.business.name}</h1>
          <p className="mt-2 text-[14px] text-ink-soft">
            {[data.business.gstin && `GSTIN ${data.business.gstin}`, data.business.udyam_no && `Udyam ${data.business.udyam_no}`, data.business.city].filter(Boolean).join(" · ")}
          </p>
        </div>

        <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            ["Debtors (open)", inr(t.open), `${t.invoices_open} invoices`],
            ["Overdue past s.15", inr(t.overdue), ""],
            ["s.16 interest accrued", inr(t.interest_accrued), "not yet received"],
            ["Interest received", inr(t.interest_received), t.interest_waived ? `${inr(t.interest_waived)} waived` : ""],
          ].map(([k, v, n]) => (
            <div key={k} className="rounded-[20px] border border-border bg-surface p-4">
              <p className="text-[12px] text-ink-soft">{k}</p>
              <p className="mt-2 text-[22px] leading-none tracking-[-0.03em] text-ink figures">{v}</p>
              {n && <p className="mt-2 text-[12px] text-ink-soft">{n}</p>}
            </div>
          ))}
        </section>

        <section className="flex flex-wrap items-center gap-3 rounded-[20px] border border-border bg-surface p-4 text-[14px]">
          {data.chain.ok ? <BadgeCheck className="size-5 text-stamp" /> : <ShieldAlert className="size-5 text-danger" />}
          <span className="text-ink">{data.chain.ok ? `Audit log verified: ${data.chain.checked} hash-chained entries, none altered.` : "Audit log check failed: an entry was changed or removed."}</span>
          {t.credits > 0 && <span className="text-ink-soft">Credit notes and discounts issued: {inr(t.credits)}.</span>}
        </section>

        <section className="rounded-[20px] border border-border bg-surface p-4 md:p-6">
          <h2 className="text-[16px] font-semibold text-ink">Downloads</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {[
              ["Debtors ledger (CSV)", ex("kind=ledger")],
              ["Tally XML (this financial year)", ex("kind=tally")],
              [`GSTR-1 ${prevMonth(data.as_of)} (JSON)`, ex(`kind=gstr1&period=${prevMonth(data.as_of)}`)],
              [`GSTR-1 ${prevMonth(data.as_of)} (CSV)`, ex(`kind=gstr1&period=${prevMonth(data.as_of)}&format=csv`)],
            ].map(([label, href]) => (
              <a key={label} href={href} className="inline-flex items-center gap-2 rounded-full border border-border px-3.5 py-2 text-[13px] text-ink hover:border-ink/40">
                <Download className="size-3.5" /> {label}
              </a>
            ))}
          </div>
        </section>

        <section tabIndex={0} className="overflow-x-auto rounded-[20px] border border-border bg-surface">
          <table className="w-full min-w-[600px] text-[13px]">
            <thead className="text-left text-ink-soft">
              <tr className="border-b border-border">
                {["Debtor", "Invoices", "Open", "Overdue", "Interest accrued", "Oldest"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}
              </tr>
            </thead>
            <tbody className="figures">
              {data.debtors.map((d) => (
                <tr key={d.buyer} className="border-b border-border last:border-0">
                  <td className="px-4 py-2.5 text-ink">{d.buyer}</td>
                  <td className="px-4 py-2.5">{d.invoices}</td>
                  <td className="px-4 py-2.5">{inr(d.open)}</td>
                  <td className="px-4 py-2.5">{d.overdue ? inr(d.overdue) : "–"}</td>
                  <td className="px-4 py-2.5">{d.interest ? inr(d.interest) : "–"}</td>
                  <td className="px-4 py-2.5">{d.oldest_days ? `${d.oldest_days} ${d.oldest_days === 1 ? "day" : "days"} late` : "not due"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {data.tds.length > 0 && (
          <section className="rounded-[20px] border border-border bg-surface p-4 md:p-6">
            <h2 className="text-[16px] font-semibold text-ink">TDS deducted by buyers</h2>
            <p className="mt-1 text-[13px] text-ink-soft">Check each in Form 26AS / AIS before claiming it.</p>
            <ul className="mt-3 space-y-1.5 text-[13px] figures">
              {data.tds.map((t) => (
                <li key={t.invoice + t.date + t.amount} className="flex justify-between gap-3">
                  <span className="text-ink">{t.buyer} · <span className="font-mono text-[12px]">{t.invoice}</span> · {t.date}</span>
                  <span>{inr(t.amount)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {data.gst_on_interest && data.gst_on_interest.rows.length > 0 && (
          <section className="rounded-[20px] border border-border bg-surface p-4 md:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[16px] font-semibold text-ink">GST on interest received</h2>
              <p className="text-[13px] text-ink figures">{inr(data.gst_on_interest.interest)} received · GST in it {inr(data.gst_on_interest.tax)}</p>
            </div>
            <p className="mt-1 text-[13px] text-ink-soft">{data.gst_on_interest.note}</p>
            <ul className="mt-3 space-y-1.5 text-[13px] figures">
              {data.gst_on_interest.rows.map((r) => (
                <li key={r.invoice} className="flex justify-between gap-3">
                  <span className="text-ink">{r.buyer} · <span className="font-mono text-[12px]">{r.invoice}</span>{r.received_on ? ` · ${r.received_on}` : ""}</span>
                  <span>{inr(r.interest)} · {r.gst_rate}% · {inr(r.tax)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="rounded-[20px] border border-border bg-surface p-4 md:p-6">
          <h2 className="text-[16px] font-semibold text-ink">Notes to the owner</h2>
          <ul className="mt-3 space-y-2 text-[14px] text-ink">
            {data.notes.map((n) => <li key={n.at + n.text} className="rounded-xl bg-paper px-3 py-2">{n.text} <span className="text-[12px] text-ink-soft">· {n.at.slice(0, 10)}</span></li>)}
            {!data.notes.length && <li className="text-ink-soft">No notes yet.</li>}
          </ul>
          <div className="mt-3 flex gap-2">
            <input value={note} onChange={(e) => { setNote(e.target.value); setSent(false); }} maxLength={1000} placeholder="e.g. Please share Form 16A for Sutra Retail's TDS" aria-label="Note to the owner"
              className="min-w-0 flex-1 rounded-xl border border-border px-3 py-2 text-[14px] outline-none focus:border-ink/40" />
            <button type="button" disabled={note.trim().length < 2} onClick={sendNote} className="rounded-xl bg-ink px-4 text-[14px] text-white disabled:opacity-50">Add note</button>
          </div>
          {sent && <p className="mt-2 text-[12px] text-stamp">Saved to the owner&apos;s audit log.</p>}
        </section>

        <ul className="space-y-1 text-[12px] text-ink-soft">{data.notices.map((n) => <li key={n}>{n}</li>)}</ul>
      </main>
    </div>
  );
}
