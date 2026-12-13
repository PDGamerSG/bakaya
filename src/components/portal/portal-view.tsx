"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FileDown, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { TestNotice, useBuyerText } from "@/components/pay/buyer-frame";
import { selectedPrincipal } from "@/lib/buyer-balance";
import { api, inr } from "@/lib/client";
import { addDays, round2 } from "@/lib/legal";
import { referencePattern } from "@/lib/portal-rules";
import type { portalView } from "@/lib/portal";

type Portal = Awaited<ReturnType<typeof portalView>>;

const field = "mt-1 block min-h-11 w-full min-w-0 rounded-xl border border-border bg-surface px-3 text-base text-ink";
const secondary = "inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-border bg-surface px-4 py-2 text-sm font-medium text-khata hover:bg-paper-2 disabled:opacity-60";

export function PortalView({ token, data }: { token: string; data: Portal }) {
  const { lang, text, date } = useBuyerText();
  const router = useRouter();
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [action, setAction] = useState<"promise" | { invoice: string } | null>(null);
  const [busy, startAction] = useTransition();
  const [paid, setPaid] = useState<number | null>(null);
  const [erased, setErased] = useState(false);
  const chosen = data.invoices.filter((i) => i.status !== "disputed" && i.dispute?.status !== "open" && i.balance > 0 && !excluded.has(i.id));

  function submit(form: FormData) {
    if (!action) return;
    const day = String(form.get("date"));
    const promise = action === "promise";
    const body = promise
      ? { invoice_ids: chosen.map((i) => i.id), date: day }
      : { invoice_id: action.invoice, date: day, reference: form.get("reference"), amount: Number(form.get("amount")) };
    startAction(async () => {
      try {
        await api(`/api/portal/${token}/${promise ? "promise" : "remittance"}`, { body });
        setAction(null);
        toast.success(promise ? text("promised", { date: date(day) }) : text("adviceSent"));
        router.refresh();
      } catch (error) {
        toast.error(!promise && (error as { status?: number }).status === 409 ? text("duplicateAdvice") : text("error"));
      }
    });
  }

  function actionForm(invoice?: Portal["invoices"][number]) {
    return (
      <form className="mt-3 space-y-3 rounded-2xl bg-paper-2 p-4 text-sm text-ink" onSubmit={(event) => {
        event.preventDefault();
        submit(new FormData(event.currentTarget));
      }}>
        <p className="leading-relaxed text-ink-soft">{text(invoice ? "adviceNote" : "scheduleNote")}</p>
        {invoice && (
          <>
            <label className="block">
              UTR / {text("reference")}
              <input required className={field} name="reference" maxLength={64} autoComplete="off"
                onChange={(e) => e.target.setCustomValidity(referencePattern.test(e.target.value.trim()) ? "" : text("referenceHint"))} />
              <span className="mt-1 block text-xs text-ink-soft">{text("referenceHint")}</span>
            </label>
            <label className="block">
              {text("paid")} (₹)
              <input required className={field} name="amount" type="number" step="0.01" inputMode="decimal"
                min="0.01" max={round2(invoice.balance + invoice.interest_so_far)} />
            </label>
          </>
        )}
        <label className="block">
          {text("date")}
          <input required className={field} name="date" type="date"
            min={invoice ? undefined : data.as_of} max={invoice ? data.as_of : addDays(data.as_of, 60)} />
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={busy} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-khata px-4 py-2 font-medium text-white disabled:opacity-60">
            {busy && <Loader2 className="size-4 animate-spin" />} {text("send")}
          </button>
          <button type="button" disabled={busy} className={secondary} onClick={() => setAction(null)}>{text("cancel")}</button>
        </div>
      </form>
    );
  }

  function pay() {
    startAction(async () => {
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
        <a className={`${secondary} mt-4`} href={`/api/portal/${token}/export?format=csv`} download>
          <FileDown className="size-4" aria-hidden /> {text("exportCsv")}
        </a>
      </div>
      <TestNotice />

      {data.invoices.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-border bg-surface p-5 text-[15px] text-ink">{text("empty")}</p>
      ) : (
        <ul className="mt-4 divide-y divide-border rounded-2xl border border-border bg-surface px-5 md:px-6">
          {data.invoices.map((i) => {
            const held = i.status === "disputed" || i.dispute?.status === "open";
            return (
              <li key={i.id} className="flex gap-3 py-4">
                <input
                  type="checkbox"
                  className="mt-1 size-4 shrink-0 accent-[var(--khata)]"
                  aria-label={`${text("invoice")} ${i.number}`}
                  disabled={held || busy || !i.balance || action !== null}
                  checked={chosen.includes(i)}
                  onChange={(e) => {
                    const next = new Set(excluded);
                    if (e.target.checked) next.delete(i.id);
                    else next.add(i.id);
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
                  {i.promise_date && <p className="mt-2 font-medium text-ink">{text("promised", { date: date(i.promise_date) })}</p>}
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
                  {action === null && i.balance > 0 && (
                    <button className={`${secondary} mt-3`} type="button" disabled={busy} onClick={() => setAction({ invoice: i.id })}>
                      {text("paidAlready")}
                    </button>
                  )}
                  {action && action !== "promise" && action.invoice === i.id && actionForm(i)}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {chosen.length > 0 && (!action || action === "promise") && (
        <>
          <p className="mt-5 text-sm text-ink-soft">{text("selected")} · {chosen.length}</p>
          {action === "promise" ? actionForm() : (
            <>
              <button className={`${secondary} mt-3 w-full`} type="button" disabled={busy || chosen.length > 50} onClick={() => setAction("promise")}>
                {text("schedule")}
              </button>
              <p className="mt-4 text-[13px] text-ink-soft">{text("principalOnly")}</p>
              <button type="button" onClick={pay} disabled={busy} className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-khata px-5 py-2 text-[16px] font-medium text-white figures transition-colors hover:bg-khata-deep disabled:opacity-60">
                {busy && <Loader2 className="size-4 animate-spin" />} {text("pay", { amount: inr(selectedPrincipal(chosen)) })}
              </button>
            </>
          )}
        </>
      )}
      <p className="mt-6 text-xs leading-relaxed text-ink-soft">{text("portalNote")}</p>
      <section className="mt-6 rounded-2xl border border-border p-4">
        <h2 className="text-sm font-medium text-ink">{text("yourData")}</h2>
        <p className="mt-1 text-xs leading-relaxed text-ink-soft">{text("yourDataNote")}</p>
        {erased ? (
          <p className="mt-3 text-sm text-stamp">{text("erasedDone")}</p>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            <a href={`/api/portal/${token}/my-data`} className={secondary}>{text("downloadData")}</a>
            <button type="button" className="rounded-full px-4 py-2 text-sm text-danger hover:bg-danger/5" disabled={busy} onClick={() => {
              if (!window.confirm(text("eraseConfirm"))) return;
              startAction(async () => {
                try {
                  await api(`/api/portal/${token}/erase`, { body: {} });
                  setErased(true);
                } catch {
                  toast.error(text("error"));
                }
              });
            }}>{text("eraseData")}</button>
          </div>
        )}
      </section>
      {data.supplier.udyam_no && <p className="mt-6 text-xs text-ink-soft">{text("supplier")} · Udyam {data.supplier.udyam_no}{data.supplier.gstin && ` · GSTIN ${data.supplier.gstin}`}</p>}
    </>
  );
}
