"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { FileDown, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Stamp } from "@/components/brand/stamp";
import { api, fmtDate, inr } from "@/lib/client";

type Row = {
  number: string;
  invoice_date: string;
  due_date: string;
  total: number;
  paid: number;
  credited: number;
  balance: number;
  days_late: number;
  interest_so_far: number;
  status: string;
  offer: { amount: number; pay_by: string; interest_waived: number } | null;
  dispute: { status: string; category: string } | null;
  pay_token: string;
  invoice_copy: string;
};

type Portal = {
  supplier: { name: string; city: string | null; gstin: string | null; udyam_no: string | null; upi_id: string | null };
  buyer: { name: string };
  as_of: string;
  totals: { balance: number; overdue: number; interest_so_far: number; invoices: number };
  invoices: Row[];
  note: string;
};

/** Buyer portal: every open invoice from one supplier, paid together or one by one. */
export function PortalView({ token }: { token: string }) {
  const [data, setData] = useState<Portal | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [paid, setPaid] = useState<number | null>(null);

  const load = useCallback(() => {
    api<Portal>(`/api/portal/${token}`)
      .then((d) => {
        setData(d);
        setPicked(new Set(d.invoices.filter((i) => i.dispute?.status !== "open").map((i) => i.number)));
      })
      .catch((e: Error & { status?: number }) => setError(e.status === 404 ? "This link is not valid any more. Ask the supplier for a new one." : e.message));
  }, [token]);
  useEffect(load, [load]);

  const pay = async () => {
    setBusy(true);
    try {
      const r = await api<{ total: number }>(`/api/portal/${token}/pay`, { body: { invoices: [...picked] } });
      setPaid(r.total);
      load();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (error) return <Shell><h1 className="text-[28px] font-medium tracking-[-0.04em] text-ink">Link not found</h1><p className="mt-3 text-[15px] text-ink-soft">{error}</p></Shell>;
  if (!data) return <Shell><div className="h-64 animate-pulse rounded-2xl bg-paper-2" aria-busy="true" aria-label="Loading" /></Shell>;

  const chosen = data.invoices.filter((i) => picked.has(i.number));
  const sum = chosen.reduce((s, i) => s + i.balance, 0);

  return (
    <Shell>
      <p className="text-[14px] text-ink-soft">
        Invoices from <span className="text-ink">{data.supplier.name}</span>
        {data.supplier.city ? `, ${data.supplier.city}` : ""} to {data.buyer.name}
      </p>
      {paid !== null && (
        <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl border border-stamp/25 bg-stamp/[0.05] px-5 py-4">
          <Stamp tone="paid" slam className="px-3 py-1 text-[14px]">Paid</Stamp>
          <p className="text-[14px] text-ink">{inr(paid)} paid (test mode). The supplier has been told.</p>
        </div>
      )}
      <div className="mt-5 rounded-2xl border border-border bg-surface p-5 md:p-6">
        <p className="eyebrow">Total owed</p>
        <h1 className="mt-2 text-[40px] leading-none font-medium tracking-[-0.04em] text-ink figures md:text-[44px]">{inr(data.totals.balance)}</h1>
        <p className="mt-3 text-[14px] leading-[1.6] text-ink-soft">
          owed on {data.totals.invoices} {data.totals.invoices === 1 ? "invoice" : "invoices"}
          {data.totals.overdue > 0 ? `, ${inr(data.totals.overdue)} past due with ${inr(data.totals.interest_so_far, 2)} interest so far` : ""}.
        </p>
      </div>

      {data.invoices.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-border bg-surface p-5 text-[15px] text-ink md:p-6">Nothing is due. Thank you.</p>
      ) : (
        <ul className="mt-4 divide-y divide-border rounded-2xl border border-border bg-surface px-5 md:px-6">
          {data.invoices.map((i) => {
            const held = i.dispute?.status === "open";
            return (
              <li key={i.number} className="flex gap-3 py-4">
                <input
                  type="checkbox"
                  className="mt-1 size-4 accent-[var(--khata)]"
                  aria-label={`Pay ${i.number}`}
                  disabled={held}
                  checked={picked.has(i.number)}
                  onChange={(e) => setPicked((s) => { const n = new Set(s); if (e.target.checked) n.add(i.number); else n.delete(i.number); return n; })}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="font-mono text-[13px] text-ink">{i.number}</p>
                    <p className="text-[15px] font-medium text-ink figures">{inr(i.balance)}</p>
                  </div>
                  <p className="mt-0.5 text-[13px] text-ink-soft">
                    Due {fmtDate(i.due_date)}
                    {i.days_late > 0 ? <span className="text-danger"> · {i.days_late} {i.days_late === 1 ? "day" : "days"} late, {inr(i.interest_so_far, 2)} interest</span> : ""}
                    {i.credited ? ` · ${inr(i.credited)} credited` : ""}
                    {held ? " · on hold: you raised an issue" : ""}
                  </p>
                  {i.offer && (
                    <p className="mt-1 text-[13px] text-stamp">
                      Offer: pay {inr(i.offer.amount)} by {fmtDate(i.offer.pay_by)}, {inr(i.offer.interest_waived)} interest waived.
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
                    <Link href={`/pay/${i.pay_token}`} className="text-carbon underline underline-offset-4">
                      {i.offer ? "Accept offer or pay part" : "Pay part or raise an issue"}
                    </Link>
                    <a href={i.invoice_copy} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-ink-soft underline underline-offset-4">
                      <FileDown className="size-3.5" aria-hidden /> Invoice
                    </a>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {chosen.length > 0 && (
        <button type="button" onClick={pay} disabled={busy} className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-khata px-5 text-[16px] font-medium text-white figures transition-colors hover:bg-khata-deep disabled:opacity-60">
          {busy && <Loader2 className="size-4 animate-spin" />} Pay {inr(sum)} for {chosen.length} {chosen.length === 1 ? "invoice" : "invoices"} (test mode)
        </button>
      )}
      <p className="mt-6 text-[12px] leading-[1.6] text-ink-soft">{data.note}</p>
      {data.supplier.udyam_no && <p className="mt-1 text-[12px] text-ink-soft">Supplier Udyam {data.supplier.udyam_no}{data.supplier.gstin ? ` · GSTIN ${data.supplier.gstin}` : ""}</p>}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col">
      <main className="mx-auto w-full max-w-[34rem] flex-1 px-4 pt-6 pb-16 sm:px-5 sm:pt-14">{children}</main>
      <footer className="pb-8 text-center text-[12px] text-ink-soft/80">
        Buyer page by <span className="font-semibold tracking-[-0.03em] text-ink-soft">bakaya</span>, for the supplier named above.
      </footer>
    </div>
  );
}
