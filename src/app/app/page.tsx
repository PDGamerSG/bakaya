"use client";

import NumberFlow from "@number-flow/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Download, FileText, Loader2, Mic, Pause, Play, RefreshCw, Scale } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { BuyerActions, Grade } from "@/components/app/buyer-actions";
import { useShell } from "@/components/app/shell";
import { AgeingBar, AskBakaya, ImportLedger, MatchBankStatement, NegotiationLimits, ReminderExperiment } from "@/components/app/dashboard-extras";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { addDays } from "@/lib/legal";
import { YourAssociation } from "@/components/app/your-association";
import { YourVoice } from "@/components/app/your-voice";
import { AccountantLink } from "@/components/app/accountant-link";
import { ShowWorking } from "@/components/app/show-working";
import { DemoTour } from "@/components/app/demo-tour";
import { Stamp, StatusStamp } from "@/components/brand/stamp";
import { ACTION_LABEL, api, fmtDate, inr, LANG_NAME, STAGE_LABEL, type Dashboard, type InvoiceRow } from "@/lib/client";

const money = { style: "currency", currency: "INR", maximumFractionDigits: 0 } as const;

export default function LedgerPage() {
  const { version, refresh, setToday } = useShell();
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ticking, setTicking] = useState(false);
  const [view, setView] = useState<"open" | "overdue" | "paid" | "all">("open");

  const load = useCallback(async (tick = false) => {
    try {
      const d = await api<Dashboard>(`/api/dashboard${tick ? "?tick=1" : ""}`);
      setData(d);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load, version]);

  const runDue = async () => {
    setTicking(true);
    await load(true);
    setTicking(false);
    toast.success("Ran every ladder step that was due.");
  };

  const resetDemo = async () => {
    if (!window.confirm("Restore your demo copy to the start? Invoices you created in it will be removed. Nobody else is affected.")) return;
    try {
      await api("/api/demo/reset", { body: {} });
      if (data) window.localStorage.removeItem(`bakaya-tour:${data.business.id}`);
      setToday(new Date().toISOString().slice(0, 10));
      toast.success("Demo data restored.");
      refresh();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  if (error) {
    return (
      <div className="py-24 text-center">
        <p className="text-[16px] text-ink">The ledger did not load: {error}</p>
        <button type="button" onClick={() => load()} className="mt-4 text-[14px] text-carbon underline underline-offset-4">
          Try again
        </button>
      </div>
    );
  }
  if (!data) return <LedgerSkeleton />;

  const { business, kpis, invoices, buyers, eligibility, cash_forecast } = data;
  const firstInvoice = invoices.reduce((first, inv) => inv.invoice_date < first ? inv.invoice_date : first, data.today);
  const waiting = invoices.filter((i) => i.open_action && i.status !== "paid");
  const open = invoices.filter((i) => i.status !== "paid");
  const paid = invoices.filter((i) => i.status === "paid");
  const overdueRows = open.filter((i) => i.days_overdue > 0);
  const views = [
    { id: "open", label: "Open", rows: open },
    { id: "overdue", label: "Overdue", rows: overdueRows },
    { id: "paid", label: "Paid", rows: paid },
    { id: "all", label: "All", rows: [...open, ...paid] },
  ] as const;
  const shown: InvoiceRow[] = [...(views.find((v) => v.id === view)?.rows ?? open)];

  return (
    <div className="space-y-8">
      {/* Title */}
      <section className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="eyebrow">Ledger</p>
          <h1 className="mt-2 text-[32px] leading-[1.05] tracking-[-0.045em] text-ink md:text-[40px]">
            {business.name}
          </h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-[14px] text-ink-soft">
            <span>{business.owner_name}</span>
            <span className="font-mono text-[12px]">{business.udyam_no}</span>
            <span className="capitalize">{business.category} enterprise</span>
            {eligibility.eligible ? (
              <Stamp tone="paid">Can claim under s.16</Stamp>
            ) : (
              <Stamp tone="waiting">Check eligibility</Stamp>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Briefing />
          <button
            type="button"
            onClick={runDue}
            disabled={ticking}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 text-[13px] text-ink transition-colors hover:border-ink/25 disabled:opacity-60"
          >
            {ticking ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />} Run due steps
          </button>
          <Link
            href="/app/new"
            className="hidden h-9 items-center gap-1.5 rounded-full bg-ink px-4 text-[13px] font-medium text-white transition-[background-color,transform] hover:bg-khata-deep active:scale-[0.97] sm:inline-flex"
          >
            <Mic className="size-3.5" /> Speak a new sale
          </Link>
        </div>
      </section>

      {/* Books: imports and exports for the accountant, kept quiet */}
      <section aria-label="Books and filings" className="toolbar -mt-3 flex flex-wrap items-center gap-1 rounded-2xl border border-border bg-surface p-1.5">
        <span className="px-2.5 text-[12px] text-ink-soft">Books</span>
        <ImportLedger onDone={refresh} />
        <MatchBankStatement today={data.today} onDone={refresh} />
        <span aria-hidden className="mx-1 hidden h-5 w-px bg-border sm:block" />
        <a href="/api/export" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 text-[13px] text-ink transition-colors hover:border-ink/25">
          <Download className="size-3.5" /> Ledger CSV
        </a>
        <a
          href={`/api/export/tally?from=${firstInvoice}&to=${data.today}`}
          title={`Sales and receipts from ${firstInvoice} to ${data.today}`}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 text-[13px] text-ink transition-colors hover:border-ink/25"
        >
          <Download className="size-3.5" /> Tally XML
        </a>
        <Gstr1Download today={data.today} hasGstin={!!business.gstin} />
      </section>

      <DemoTour businessId={business.id} onChange={refresh} onClock={setToday} />

      {/* Totals */}
      <section aria-label="Totals">
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          <Total label="Owed to you" value={kpis.outstanding} note={`${open.length} open invoices`} />
          <Total label="Overdue" value={kpis.overdue} note={`${kpis.overdue_count} past the s.15 date`} />
          <Total
            label="Interest built up (s.16)"
            value={kpis.interest_accrued}
            note="Single-rate estimate, monthly rests"
            accent
            extra={<ShowWorking invoices={invoices} total={kpis.interest_accrued} light />}
          />
          <Total label="Recovered" value={kpis.recovered} note={`${kpis.recovered_count} paid${kpis.part_paid_count ? `, ${kpis.part_paid_count} part paid` : ""}`} />
          <Total
            label="AI cost per recovery"
            value={kpis.cost_per_recovery_inr ?? 0}
            note={`${inr(kpis.ai_cost_inr, 2)} across ${kpis.ai_calls} model calls`}
            digits={2}
          />
        </dl>
      </section>

      <AskBakaya />

      {/* Ranked collection worklist */}
      {data.worklist && data.worklist.items.length > 0 ? (
        <section aria-labelledby="collect-h">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="collect-h" className="text-[18px] font-medium tracking-[-0.025em] text-ink">
              Collect today
            </h2>
            <span className="text-[13px] text-ink-soft">
              {inr(data.worklist.at_stake)} across the top {data.worklist.items.length}
              {data.worklist.more ? ` · ${data.worklist.more} more open` : ""}
            </span>
          </div>
          <p className="mt-1 text-[14px] text-ink-soft">Ranked by amount, days late, the buyer&apos;s record and deadlines. Steps with legal weight wait for you.</p>
          <ol className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2">
            {data.worklist.items.map((w, k) => (
              <li key={w.invoice_id}>
                <Link
                  href={`/app/invoices/${w.invoice_id}${w.action === "call" ? "#call" : ""}`}
                  className="group flex h-full gap-3.5 rounded-2xl border border-border bg-surface py-3.5 pr-4 pl-3.5 transition-[border-color,box-shadow] hover:border-ink/20 hover:shadow-[0_12px_32px_-22px_rgb(13_16_23/0.4)]"
                >
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-paper text-[12px] font-semibold text-ink figures">{k + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="text-[15px] font-medium text-ink">{w.action_label}</span>
                      <span className="shrink-0 text-[13px] text-ink figures">{inr(w.balance)}</span>
                    </span>
                    <span className="block truncate text-[13px] text-ink-soft">
                      {w.buyer_name} · <span className="font-mono text-[12px]">{w.number}</span>
                      {w.grade ? ` · grade ${w.grade}` : ""}
                    </span>
                    <span className="mt-1.5 block space-y-0.5 text-[12px] leading-[1.45] text-ink-soft">
                      {w.reasons.slice(0, 3).map((r) => (
                        <span key={r} className="block">· {r}</span>
                      ))}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
          {(data.worklist.waiting.length > 0 || data.worklist.disputed.length > 0) && (
            <p className="mt-3 text-[13px] text-ink-soft">
              {data.worklist.waiting.length > 0 && <>Waiting on {data.worklist.waiting.length} promise{data.worklist.waiting.length > 1 ? "s" : ""} (next: {data.worklist.waiting[0].buyer_name}, {fmtDate(data.worklist.waiting[0].promise_date)}). </>}
              {data.worklist.disputed.length > 0 && <>{data.worklist.disputed.length} disputed, paused until resolved.</>}
            </p>
          )}
        </section>
      ) : waiting.length > 0 && (
        <section aria-labelledby="waiting-h">
          <h2 id="waiting-h" className="text-[18px] font-medium tracking-[-0.025em] text-ink">
            Waiting on you
          </h2>
          <ul className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2">
            {waiting.map((inv) => (
              <li key={inv.id}>
                <Link href={`/app/invoices/${inv.id}`} className="flex items-center gap-4 rounded-2xl border border-border bg-surface py-3.5 pr-4 pl-3.5">
                  <ActionIcon action={inv.open_action!} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-medium text-ink">{ownerActionLabel(inv)}</span>
                    <span className="block truncate text-[13px] text-ink-soft">{inv.buyer_name} · {inr(inv.balance)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* The ledger */}
      <section aria-labelledby="ledger-h" className="rounded-[20px] border border-border bg-surface">
        <div className="flex items-baseline justify-between px-5 pt-5 md:px-6">
          <h2 id="ledger-h" className="text-[18px] font-medium tracking-[-0.025em] text-ink">
            Invoices
          </h2>
          <span className="text-[13px] text-ink-soft">Demo date {fmtDate(data.today)}</span>
        </div>
        {invoices.length > 0 && (
          <div role="tablist" aria-label="Invoice filter" className="mt-3 flex flex-wrap gap-1.5 px-5 md:px-6">
            {views.map((v) => (
              <button
                key={v.id}
                type="button"
                role="tab"
                aria-selected={view === v.id}
                onClick={() => setView(v.id)}
                className={cn(
                  "rounded-full px-3 py-1 text-[13px] transition-colors",
                  view === v.id ? "bg-ink text-white" : "bg-paper text-ink-soft hover:text-ink",
                )}
              >
                {v.label} <span className="figures opacity-70">{v.rows.length}</span>
              </button>
            ))}
          </div>
        )}
        {invoices.length === 0 ? (
          <EmptyLedger />
        ) : shown.length === 0 ? (
          <p className="px-5 py-8 text-[14px] text-ink-soft md:px-6">Nothing here.</p>
        ) : (
          <InvoiceTable rows={shown} />
        )}
      </section>

      {data.ageing && <AgeingBar a={data.ageing} today={data.today} />}

      <YourVoice key={data.business.id} />
      <AccountantLink key={`ca-${data.business.id}`} />
      <YourAssociation key={`${data.business.id}/${version}`} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <NegotiationLimits />
        <ReminderExperiment version={version} />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[1.4fr_1fr]">
        <BuyersSection buyers={buyers} />
        {cash_forecast && <Forecast f={cash_forecast} invoices={invoices} />}
      </div>

      <section className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6 text-[13px] text-ink-soft">
        <p>
          Everything here runs on a demo clock with test payments. Messages are stored, not delivered.{" "}
          <a href="/api/evals" target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-ink">
            Check the legal maths
          </a>
          .
        </p>
        <button type="button" onClick={resetDemo} className="text-ink-soft underline underline-offset-4 hover:text-ink">
          Restore my demo copy
        </button>
      </section>
    </div>
  );
}

function Total({
  label,
  value,
  note,
  accent,
  digits = value % 1 ? 2 : 0,
  extra,
}: {
  label: string;
  value: number;
  note: string;
  accent?: boolean;
  digits?: number;
  extra?: React.ReactNode;
}) {
  return (
    <div className={cn("rounded-2xl border p-4 md:p-5", accent ? "border-transparent bg-khata-deep text-white" : "border-border bg-surface")}>
      <dt className={cn("text-[13px]", accent ? "text-white/70" : "text-ink-soft")}>{label}</dt>
      <dd className={cn("mt-3 text-[26px] leading-none font-medium tracking-[-0.04em] figures", accent ? "text-white" : "text-ink")}>
        <NumberFlow value={value} locales="en-IN" format={{ ...money, maximumFractionDigits: digits, minimumFractionDigits: digits }} />
      </dd>
      <dd className={cn("mt-2 text-[12px]", accent ? "text-white/60" : "text-ink-soft")}>{note}</dd>
      {extra && <dd>{extra}</dd>}
    </div>
  );
}

function ownerActionLabel(inv: InvoiceRow) {
  return inv.open_action_status === "awaiting_approval" ? "Review the demand letter" : ACTION_LABEL[inv.open_action!];
}

function InvoiceTable({ rows }: { rows: InvoiceRow[] }) {
  const router = useRouter();
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full min-w-[860px] border-collapse text-left text-[14px] [&_td:first-child]:pl-5 [&_th:first-child]:pl-5 md:[&_td:first-child]:pl-6 md:[&_th:first-child]:pl-6 [&_td:last-child]:pr-5 [&_th:last-child]:pr-5">
        <thead>
          <tr className="border-y border-border bg-paper/60 text-[12px] text-ink-soft">
            <th className="py-2.5 pr-4 font-normal">Invoice</th>
            <th className="py-2.5 pr-4 font-normal">Buyer</th>
            <th className="py-2.5 pr-4 font-normal">Due (s.15)</th>
            <th className="py-2.5 pr-4 text-right font-normal">Balance</th>
            <th className="py-2.5 pr-4 text-right font-normal">Interest</th>
            <th className="py-2.5 pr-4 font-normal">Status</th>
            <th className="py-2.5 font-normal">Next step</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((inv) => (
            <tr
              key={inv.id}
              onClick={() => router.push(`/app/invoices/${inv.id}`)}
              className={cn(
                "cursor-pointer border-b border-border transition-colors last:border-b-0 hover:bg-paper/70",
                inv.status === "paid" && "text-ink-soft",
              )}
            >
              <td className="py-3.5 pr-4">
                <Link href={`/app/invoices/${inv.id}`} className="font-mono text-[12.5px] whitespace-nowrap text-ink hover:text-carbon" onClick={(e) => e.stopPropagation()}>
                  {inv.number}
                </Link>
                <span className="block text-[12px] text-ink-soft">{fmtDate(inv.invoice_date)}</span>
              </td>
              <td className="py-3.5 pr-4">
                <Link href={`/app/buyers/${inv.buyer_id}`} onClick={(e) => e.stopPropagation()} className="block text-ink hover:text-carbon hover:underline">
                  {inv.buyer_name}
                </Link>
                <span className="block text-[12px] text-ink-soft">Writes in {LANG_NAME[inv.buyer_language] ?? inv.buyer_language}</span>
              </td>
              <td className="py-3.5 pr-4 figures">
                {fmtDate(inv.due_date)}
                <span className={cn("block text-[12px]", inv.days_overdue > 0 && inv.status !== "paid" ? "text-danger" : "text-ink-soft")}>
                  {inv.status === "paid"
                    ? "Settled"
                    : inv.days_overdue > 0
                      ? `${inv.days_overdue} ${inv.days_overdue === 1 ? "day" : "days"} late`
                      : inv.days_to_due === 0
                        ? "Due today"
                        : `in ${inv.days_to_due} days`}
                </span>
              </td>
              <td className="py-3.5 pr-4 text-right figures">
                <span className="font-medium text-ink">{inr(inv.balance)}</span>
                {inv.amount_paid > 0 && (
                  <span className="block text-[12px] text-ink-soft">{inr(inv.amount_paid)} paid</span>
                )}
              </td>
              <td className="py-3.5 pr-4 text-right figures text-danger">
                {inv.interest_accrued > 0 ? inr(inv.interest_accrued, 2) : <span className="text-ink-soft">–</span>}
              </td>
              <td className="py-3.5 pr-4">
                <StatusStamp status={inv.status} daysOverdue={inv.days_overdue} onPlan={!!inv.plan?.length} />
              </td>
              <td className="py-3.5 text-[13px]">
                {inv.open_action ? (
                  <span className="font-medium text-haldi">{ownerActionLabel(inv)}</span>
                ) : inv.next_stage ? (
                  <span className="text-ink-soft">
                    {STAGE_LABEL[inv.next_stage] ?? inv.next_stage}
                    <span className="block text-[12px]">{fmtDate(inv.next_date)}</span>
                  </span>
                ) : (
                  <span className="text-ink-soft">–</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BuyersSection({ buyers }: { buyers: Dashboard["buyers"] }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [risk, setRisk] = useState<Record<string, string>>({});

  const checkRisk = async (id: string) => {
    setBusy(`risk:${id}`);
    try {
      const r = await api<{ risk_note: string }>(`/api/buyers/${id}/risk`, { body: {} });
      setRisk((m) => ({ ...m, [id]: r.risk_note }));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <section aria-labelledby="buyers-h" className="rounded-[20px] border border-border bg-surface p-5 md:p-6">
      <h2 id="buyers-h" className="text-[18px] font-medium tracking-[-0.025em] text-ink">
        <Link href="/app/buyers" className="hover:text-carbon">Buyers</Link>
      </h2>
      <p className="mt-1 text-[14px] text-ink-soft">Graded on how they have paid you: on time, late, broken promises.</p>
      <ul className="mt-4 divide-y divide-border">
        {buyers.map((b) => (
          <li key={b.buyer_id} className="py-4 last:pb-0">
            <div className="flex items-start gap-4">
              <Grade grade={b.score?.grade} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <Link href={`/app/buyers/${b.buyer_id}`} className="text-[15px] font-medium text-ink hover:text-carbon hover:underline">
                    {b.buyer_name}
                  </Link>
                  <p className="text-[16px] font-medium text-ink figures">{inr(b.outstanding)}</p>
                </div>
                <p className="mt-0.5 text-[13px] text-ink-soft">
                  {b.invoices} {b.invoices === 1 ? "invoice" : "invoices"}
                  {b.max_days_overdue > 0 ? `, oldest ${b.max_days_overdue} ${b.max_days_overdue === 1 ? "day" : "days"} late` : ""}
                  {b.score ? `. Averages ${b.score.avg_days_late} days late, counting open invoices` : ""}
                  {b.score?.broken_promises ? `, ${b.score.broken_promises} broken promises` : ""}.
                </p>
                <BuyerActions id={b.buyer_id} name={b.buyer_name} overdue={b.max_days_overdue > 0}>
                  <SmallButton onClick={() => checkRisk(b.buyer_id)} busy={busy === `risk:${b.buyer_id}`}>
                    {busy === `risk:${b.buyer_id}` ? "Searching the web, up to 40 s" : "Check public web signals"}
                  </SmallButton>
                </BuyerActions>
                {risk[b.buyer_id] && (
                  <p className="mt-3 rounded-xl bg-paper px-3 py-2.5 text-[13px] leading-[1.6] text-ink">
                    {risk[b.buyer_id]}
                    <span className="mt-1 block text-[12px] text-ink-soft">Public web signals, not a credit report.</span>
                  </p>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Forecast({ f, invoices }: { f: NonNullable<Dashboard["cash_forecast"]>; invoices: InvoiceRow[] }) {
  const pct = f.face_value > 0 ? Math.round((f.expected / f.face_value) * 100) : 0;
  const byId = new Map(invoices.map((inv) => [inv.id, inv]));
  const labels = {
    due: "Due dates", promised: "Promised payments", instalments: "Agreed instalments",
    unscheduled_overdue: "Unscheduled overdue", disputed: "Disputed",
  };
  function bucket(key: keyof typeof labels) {
    const { total, invoice_ids } = f.buckets[key];
    const summary = (
      <span className="inline-flex w-full items-baseline justify-between gap-3">
        <span>{labels[key]} <span className="text-ink-soft">({invoice_ids.length})</span></span>
        <span className="font-medium figures">{inr(total)}</span>
      </span>
    );
    if (!invoice_ids.length) return <div className="py-2 text-ink-soft">{summary}</div>;
    return (
      <details className="border-b border-border last:border-0">
        <summary className="cursor-pointer py-2 text-ink marker:text-khata hover:text-khata">
          <span className="inline-block w-[calc(100%-1.25rem)]">{summary}</span>
        </summary>
        <ul className="mb-2 space-y-2 rounded-lg bg-paper-2 p-3 text-[13px]">
          {invoice_ids.map((id) => {
            const invoice = byId.get(id);
            const dates = f.by_date.filter((line) => line.invoice_id === id && line.bucket === key);
            return (
              <li key={id}>
                <Link className="text-khata underline underline-offset-2" href={`/app/invoices/${id}`}>
                  {invoice?.buyer_name} · {invoice?.number}
                </Link>
                {dates.map((line, index) => (
                  <div key={index} className="mt-1 flex justify-between gap-2 text-ink-soft figures">
                    <span>{fmtDate(line.date)}</span><span>{inr(line.amount)}</span>
                  </div>
                ))}
              </li>
            );
          })}
        </ul>
      </details>
    );
  }
  return (
    <section aria-labelledby="forecast-h" className="rounded-[20px] border border-border bg-surface p-5 md:p-6">
      <h2 id="forecast-h" className="text-[18px] font-medium tracking-[-0.025em] text-ink">
        Cash in the next {f.horizon_days} days
      </h2>
      <p className="mt-1 text-[14px] text-ink-soft">We weight scheduled balances by each buyer’s payment history and give less weight to unconfirmed dates.</p>
      <div className="mt-6">
        <p className="text-[40px] leading-none font-medium tracking-[-0.045em] text-ink figures">
          <NumberFlow value={f.expected} locales="en-IN" format={{ ...money, maximumFractionDigits: 2 }} />
        </p>
        <p className="mt-2 text-[13px] text-ink-soft figures">
          expected out of {inr(f.face_value)} scheduled ({pct}%)
        </p>
        <div
          className="mt-5 h-2 w-full overflow-hidden rounded-full bg-paper-2"
          role="meter"
          aria-valuemin={0}
          aria-valuemax={f.face_value}
          aria-valuenow={f.expected}
          aria-label="Expected cash compared with scheduled balances"
          title={`${inr(f.expected)} expected of ${inr(f.face_value)}`}
        >
          <div className="h-full rounded-full bg-stamp transition-[width] duration-700 ease-out" style={{ width: `${pct}%` }} />
        </div>
      </div>
      <div className="mt-4 text-[14px]">
        {bucket("due")}
        {bucket("promised")}
        {bucket("instalments")}
        <h3 className="mt-4 text-[13px] font-medium text-ink-soft">Excluded from expected cash</h3>
        {bucket("unscheduled_overdue")}
        {bucket("disputed")}
      </div>
    </section>
  );
}

function Briefing() {
  const [state, setState] = useState<"idle" | "loading" | "playing">("idle");
  const [script, setScript] = useState<{ text: string; english: string } | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => () => audioRef.current?.pause(), []);

  const play = async () => {
    if (state === "playing") {
      audioRef.current?.pause();
      setState("idle");
      return;
    }
    setState("loading");
    try {
      const r = await api<{ script: string; english: string; audio: { audioBase64: string; mime: string } | null }>(
        "/api/digest?audio=1",
      );
      setScript({ text: r.script, english: r.english });
      if (!r.audio) {
        toast.info("Voice is not set up, so here is the briefing as text.");
        setState("idle");
        return;
      }
      const a = new Audio(`data:${r.audio.mime};base64,${r.audio.audioBase64}`);
      audioRef.current = a;
      a.onended = () => setState("idle");
      await a.play();
      setState("playing");
    } catch (e) {
      toast.error((e as Error).message);
      setState("idle");
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={play}
        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 text-[13px] font-medium text-ink transition-[border-color,transform] hover:border-ink/25 active:scale-[0.97]"
      >
        {state === "loading" ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : state === "playing" ? (
          <Pause className="size-3.5" />
        ) : (
          <Play className="size-3.5" />
        )}
        Today&apos;s briefing
      </button>
      {script && (
        <div className="absolute top-11 right-0 z-30 w-[min(92vw,380px)] rounded-2xl border border-border bg-surface p-4 text-[14px] leading-[1.6] shadow-[0_24px_48px_-24px_rgb(13_16_23/0.35)] md:left-0 md:right-auto">
          <p className="text-ink">{script.text}</p>
          {script.english && script.english !== script.text && (
            <p className="mt-2 text-[13px] text-ink-soft">{script.english}</p>
          )}
          <button type="button" onClick={() => setScript(null)} className="mt-3 text-[12px] text-ink-soft underline underline-offset-4">
            Close
          </button>
        </div>
      )}
    </div>
  );
}

function ActionIcon({ action }: { action: string }) {
  const Icon = action === "voice_call" ? Mic : action === "demand_letter" ? FileText : Scale;
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-haldi/10 text-haldi">
      <Icon className="size-4" />
    </span>
  );
}

function SmallButton({ children, onClick, busy }: { children: React.ReactNode; onClick: () => void; busy?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className="inline-flex h-7 items-center gap-1 rounded-full border border-border px-2.5 text-[12px] text-ink transition-colors hover:border-ink/25 disabled:opacity-60"
    >
      {busy && <Loader2 className="size-3 animate-spin" />}
      {children}
    </button>
  );
}

function EmptyLedger() {
  return (
    <div className="mx-5 my-5 rounded-2xl border border-dashed border-border py-14 text-center md:mx-6">
      <p className="text-[20px] font-medium tracking-[-0.03em] text-ink">No invoices yet.</p>
      <p className="mt-2 text-[14px] text-ink-soft">Say your first sale out loud and Bakaya will write it up.</p>
      <Link href="/app/new" className="mt-5 inline-flex h-10 items-center gap-1.5 rounded-full bg-ink px-4 text-[14px] font-medium text-white hover:bg-khata-deep">
        <Mic className="size-4" /> Speak a new sale
      </Link>
    </div>
  );
}

function LedgerSkeleton() {
  return (
    <div className="space-y-10" aria-busy>
      <div className="h-12 w-80 animate-pulse rounded-xl bg-paper-2" />
      <div className="h-28 animate-pulse rounded-2xl bg-paper-2" />
      <div className="h-72 animate-pulse rounded-[20px] bg-paper-2" />
    </div>
  );
}

function Gstr1Download({ today, hasGstin }: { today: string; hasGstin: boolean }) {
  const previousMonth = addDays(`${today.slice(0, 7)}-01`, -1).slice(0, 7);
  return (
    <Dialog>
      <DialogTrigger className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 text-[13px] text-ink hover:border-ink/25">
        <Download className="size-3.5" /> GSTR-1
      </DialogTrigger>
      <DialogContent className="p-6 sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle>Prepare GSTR-1</DialogTitle>
          <DialogDescription>
            This download prepares sales data for your return. You or your accountant review it and file on the GST portal.
          </DialogDescription>
        </DialogHeader>
        {hasGstin ? (
          <form action="/api/export/gstr1" method="get" className="space-y-4">
            <label className="block text-[13px] text-ink-soft">
              Invoice month
              <input type="month" name="period" required defaultValue={previousMonth}
                className="mt-1 block h-10 w-full rounded-xl border border-border bg-surface px-3 text-ink figures" />
            </label>
            <p className="text-[13px] leading-relaxed text-ink-soft">
              JSON includes B2B invoices and B2CS totals. Check the place of supply for buyers without a GSTIN.
              If their address has no clear state, the export uses yours and flags the invoice.
            </p>
            <div className="flex flex-wrap gap-2">
              <button name="format" value="json" className="h-9 rounded-full bg-ink px-4 text-[13px] font-medium text-white hover:bg-khata-deep">Download JSON</button>
              <button name="format" value="csv" className="h-9 rounded-full border border-border px-4 text-[13px] text-ink hover:border-ink/25">Download B2B CSV</button>
            </div>
          </form>
        ) : <p className="text-ink-soft">A supplier GSTIN is required to prepare GSTR-1.</p>}
      </DialogContent>
    </Dialog>
  );
}
