"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FileDown, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { TestNotice, useBuyerText } from "@/components/pay/buyer-frame";
import { selectedPrincipal } from "@/lib/buyer-balance";
import { api, inr } from "@/lib/client";
import type { portalView } from "@/lib/portal";

type Portal = Awaited<ReturnType<typeof portalView>>;

export function PortalView({ token, data }: { token: string; data: Portal }) {
  const { lang, text, date } = useBuyerText();
  const router = useRouter();
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [busy, startPayment] = useTransition();
  const [paid, setPaid] = useState<number | null>(null);
  const chosen = data.invoices.filter((i) => i.dispute?.status !== "open" && !excluded.has(i.number));

  function pay() {
    startPayment(async () => {
      try {
        const r = await api<{ total: number }>(`/api/portal/${token}/pay`, { body: { invoices: chosen.map((i) => i.number) } });
        setPaid(r.total);
        setExcluded(new Set());
        router.refresh();
        window.scrollTo(0, 0);
      } catch {
        toast.error(text("error"));
      }
    });
  }

  return (
    <>
      <p className="text-sm text-ink-soft">
        {text("supplier")} · <span className="text-ink">{data.supplier.name}</span>
        {data.supplier.city && `, ${data.supplier.city}`}
      </p>
      <p className="text-sm text-ink-soft">{text("buyer")} · {data.buyer.name}</p>
      {paid !== null && (
        <p role="status" className="mt-5 rounded-2xl border border-stamp/25 bg-stamp/[0.05] px-5 py-4 text-sm text-stamp">
          {text("paid")} · {inr(paid)}
        </p>
      )}
      <div className="mt-5 rounded-2xl border border-border bg-surface p-5 md:p-6">
        <p className="text-sm text-ink-soft">{text("principal")} · {text("asOf", { date: date(data.as_of) })}</p>
        <h1 className="mt-2 text-4xl font-medium tracking-[-0.04em] text-ink figures">{inr(data.totals.balance)}</h1>
        <p className="mt-3 text-sm leading-relaxed text-ink-soft">
          {text("invoices")} · {data.totals.invoices}
          {data.totals.overdue > 0 && <> · {text("overdue")} {inr(data.totals.overdue)}</>}
        </p>
        <p className="text-sm text-ink-soft">{text("interest")} · {inr(data.totals.interest_so_far, 2)}</p>
      </div>
      <TestNotice />

      {data.invoices.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-border bg-surface p-5 text-[15px] text-ink">{text("empty")}</p>
      ) : (
        <ul className="mt-4 divide-y divide-border rounded-2xl border border-border bg-surface px-5 md:px-6">
          {data.invoices.map((i) => {
            const held = i.dispute?.status === "open";
            return (
              <li key={i.number} className="flex gap-3 py-4">
                <input
                  type="checkbox"
                  className="mt-1 size-4 shrink-0 accent-[var(--khata)]"
                  aria-label={`${text("invoice")} ${i.number}`}
                  disabled={held || busy}
                  checked={!held && !excluded.has(i.number)}
                  onChange={(e) => {
                    const next = new Set(excluded);
                    if (e.target.checked) next.delete(i.number);
                    else next.add(i.number);
                    setExcluded(next);
                  }}
                />
                <div className="min-w-0 flex-1 text-[13px] text-ink-soft">
                  <p className="font-mono text-ink">{i.number}</p>
                  <p className="mt-1">
                    {text("due")} {date(i.due_date)}
                    {i.days_late > 0 && <span className="text-danger"> · {text("late")} {i.days_late}</span>}
                  </p>
                  <dl className="mt-2 space-y-1 figures">
                    <div className="flex justify-between gap-2 font-medium text-ink"><dt>{text("principal")}</dt><dd>{inr(i.balance)}</dd></div>
                    <div className="flex justify-between gap-2"><dt>{text("interest")}</dt><dd>{inr(i.interest_so_far, 2)}</dd></div>
                    {i.credited > 0 && <div className="flex justify-between gap-2"><dt>{text("credits")}</dt><dd>{inr(i.credited)}</dd></div>}
                  </dl>
                  {held && <p className="mt-2 text-haldi">{text("held")}</p>}
                  {i.offer && !held && (
                    <p className="mt-1 text-stamp">
                      {text("terms", { amount: inr(i.offer.amount), date: date(i.offer.pay_by), waived: inr(i.offer.interest_waived) })}
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                    <Link href={`/pay/${i.pay_token}?lang=${lang}`} className="text-carbon underline underline-offset-4">
                      {text("open")}
                    </Link>
                    <a href={i.invoice_copy} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline underline-offset-4">
                      <FileDown className="size-3.5" aria-hidden /> {text("invoice")}
                    </a>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {chosen.length > 0 && (
        <>
          <p className="mt-5 text-sm text-ink-soft">{text("selected")} · {chosen.length}</p>
          <p className="mt-1 text-[13px] text-ink-soft">{text("principalOnly")}</p>
          <button type="button" onClick={pay} disabled={busy} className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-khata px-5 py-2 text-[16px] font-medium text-white figures transition-colors hover:bg-khata-deep disabled:opacity-60">
            {busy && <Loader2 className="size-4 animate-spin" />} {text("pay", { amount: inr(selectedPrincipal(chosen)) })}
          </button>
        </>
      )}
      <p className="mt-6 text-xs leading-relaxed text-ink-soft">{text("portalNote")}</p>
      {data.supplier.udyam_no && <p className="mt-6 text-xs text-ink-soft">{text("supplier")} · Udyam {data.supplier.udyam_no}{data.supplier.gstin && ` · GSTIN ${data.supplier.gstin}`}</p>}
    </>
  );
}
