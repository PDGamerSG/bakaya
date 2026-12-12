"use client";

import NumberFlow from "@number-flow/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Download, FileText, Loader2, Mic, Pause, Play, RefreshCw, Scale } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { useShell } from "@/components/app/shell";
import { AgeingBar, AskBakaya, ImportLedger, MatchBankStatement, NegotiationLimits, ReminderExperiment } from "@/components/app/dashboard-extras";
import { DemoTour } from "@/components/app/demo-tour";
import { Stamp, StatusStamp } from "@/components/brand/stamp";
import { ACTION_LABEL, api, fmtDate, inr, LANG_NAME, STAGE_LABEL, type Dashboard, type InvoiceRow } from "@/lib/client";

const money = { style: "currency", currency: "INR", maximumFractionDigits: 0 } as const;

export default function LedgerPage() {
  const { version, refresh, setToday } = useShell();
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ticking, setTicking] = useState(false);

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
  const waiting = invoices.filter((i) => i.open_action && i.status !== "paid");
  const open = invoices.filter((i) => i.status !== "paid");
  const paid = invoices.filter((i) => i.status === "paid");

  return (
    <div className="space-y-14">
      {/* Title */}
      <section className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-[34px] leading-[1.08] tracking-[-0.015em] text-ink md:text-[42px]">
            {business.name}
          </h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-[14px] text-ink-soft">
            <span>{business.owner_name}</span>
            <span className="font-mono text-[12px]">{business.udyam_no}</span>
            <span className="capitalize">{business.category} enterprise</span>
            {eligibility.eligible ? (
              <Stamp tone="paid" className="rotate-0">Can claim under s.16</Stamp>
            ) : (
              <Stamp tone="waiting" className="rotate-0">Check eligibility</Stamp>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Briefing />
          <ImportLedger onDone={refresh} />
          <MatchBankStatement today={data.today} onDone={refresh} />
          <a
            href="/api/export"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-ink/15 px-3 text-[13px] text-ink transition-colors hover:border-ink/40"
          >
            <Download className="size-3.5" /> Ledger CSV
          </a>
          <button
            type="button"
            onClick={runDue}
            disabled={ticking}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-ink/15 px-3 text-[13px] text-ink transition-colors hover:border-ink/40 disabled:opacity-60"
          >
            {ticking ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />} Run due steps
          </button>
          <Link
            href="/app/new"
            className="hidden h-9 items-center gap-1.5 rounded-md bg-khata px-3.5 text-[13px] font-medium text-[#fbf6f2] shadow-[inset_0_-2px_0_rgb(0_0_0/0.18)] transition-[background-color,transform] hover:bg-khata-deep active:scale-[0.97] sm:inline-flex"
          >
            <Mic className="size-3.5" /> Speak a new sale
          </Link>
        </div>
      </section>

      <DemoTour businessId={business.id} onChange={refresh} onClock={setToday} />

      {/* Totals line, like the foot of an account page */}
      <section aria-label="Totals" className="border-y border-ink/15">
        <dl className="grid grid-cols-2 divide-ink/10 md:grid-cols-5 md:divide-x">
          <Total label="Owed to you" value={kpis.outstanding} note={`${open.length} open invoices`} />
          <Total label="Overdue" value={kpis.overdue} note={`${kpis.overdue_count} past the s.15 date`} />
          <Total
            label="Interest built up (s.16)"
            value={kpis.interest_accrued}
            note="18.75% a year, monthly rests"
            accent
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

      {/* Waiting on the owner */}
      {waiting.length > 0 && (
        <section aria-labelledby="waiting-h">
          <h2 id="waiting-h" className="font-display text-[24px] text-ink">
            Waiting on you
          </h2>
          <p className="mt-1 text-[14px] text-ink-soft">These steps carry legal weight or need your voice, so Bakaya waits for you.</p>
          <ul className="mt-5 grid gap-3 md:grid-cols-2">
            {waiting.map((inv) => (
              <li key={inv.id}>
                <Link
                  href={`/app/invoices/${inv.id}`}
                  className="group flex items-center gap-4 rounded-[4px] border border-haldi/40 bg-haldi/[0.08] py-3.5 pr-4 pl-4 transition-colors hover:bg-haldi/[0.14]"
                >
                  <ActionIcon action={inv.open_action!} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-medium text-ink">{ACTION_LABEL[inv.open_action!]}</span>
                    <span className="block truncate text-[13px] text-ink-soft">
                      {inv.buyer_name} · <span className="font-mono text-[12px]">{inv.number}</span> · {inr(inv.balance)},{" "}
                      {inv.days_overdue} days late
                    </span>
                  </span>
                  <span className="text-[13px] font-medium text-ink transition-transform group-hover:translate-x-0.5">Open</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* The ledger */}
      <section aria-labelledby="ledger-h">
        <div className="flex items-baseline justify-between">
          <h2 id="ledger-h" className="font-display text-[24px] text-ink">
            Invoices
          </h2>
          <span className="text-[13px] text-ink-soft">Demo date {fmtDate(data.today)}</span>
        </div>
        {invoices.length === 0 ? (
          <EmptyLedger />
        ) : (
          <InvoiceTable rows={[...open, ...paid]} />
        )}
      </section>

      {data.ageing && <AgeingBar a={data.ageing} />}

      <div className="grid gap-14 lg:grid-cols-2">
        <NegotiationLimits />
        <ReminderExperiment version={version} />
      </div>

      <div className="grid gap-14 lg:grid-cols-[1.4fr_1fr]">
        <BuyersSection buyers={buyers} />
        {cash_forecast && <Forecast f={cash_forecast} />}
      </div>

      <section className="flex flex-wrap items-center justify-between gap-4 border-t border-ink/10 pt-6 text-[13px] text-ink-soft">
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
  digits = 0,
}: {
  label: string;
  value: number;
  note: string;
  accent?: boolean;
  digits?: number;
}) {
  return (
    <div className="px-1 py-5 md:px-5 md:first:pl-0">
      <dt className="text-[13px] text-ink-soft">{label}</dt>
      <dd className={cn("mt-1.5 font-display text-[28px] leading-none figures", accent ? "text-khata" : "text-ink")}>
        {/* double rule under totals, as in an account book */}
        <span className="inline-block border-b-[3px] border-double border-current/40 pb-1">
          <NumberFlow value={value} locales="en-IN" format={{ ...money, maximumFractionDigits: digits, minimumFractionDigits: digits }} />
        </span>
      </dd>
      <dd className="mt-2 text-[12px] text-ink-soft">{note}</dd>
    </div>
  );
}

function InvoiceTable({ rows }: { rows: InvoiceRow[] }) {
  const router = useRouter();
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full min-w-[860px] border-collapse text-left text-[14px]">
        <thead>
          <tr className="border-b border-ink/20 text-[12px] text-ink-soft">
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
                "cursor-pointer border-b border-rule transition-colors hover:bg-[#fbfcf7]",
                inv.status === "paid" && "text-ink-soft",
              )}
            >
              <td className="py-3.5 pr-4">
                <Link href={`/app/invoices/${inv.id}`} className="font-mono text-[12.5px] text-ink hover:text-carbon" onClick={(e) => e.stopPropagation()}>
                  {inv.number}
                </Link>
                <span className="block text-[12px] text-ink-soft">{fmtDate(inv.invoice_date)}</span>
              </td>
              <td className="py-3.5 pr-4">
                <span className="block text-ink">{inv.buyer_name}</span>
                <span className="block text-[12px] text-ink-soft">Writes in {LANG_NAME[inv.buyer_language] ?? inv.buyer_language}</span>
              </td>
              <td className="py-3.5 pr-4 figures">
                {fmtDate(inv.due_date)}
                <span className={cn("block text-[12px]", inv.days_overdue > 0 && inv.status !== "paid" ? "text-khata" : "text-ink-soft")}>
                  {inv.status === "paid"
                    ? "Settled"
                    : inv.days_overdue > 0
                      ? `${inv.days_overdue} days late`
                      : inv.days_to_due === 0
                        ? "Due today"
                        : `in ${inv.days_to_due} days`}
                </span>
              </td>
              <td className="py-3.5 pr-4 text-right figures">
                <span className="hand text-[18px] text-carbon">{inr(inv.status === "paid" ? inv.total : inv.balance)}</span>
                {inv.amount_paid > 0 && inv.status !== "paid" && (
                  <span className="block text-[12px] text-ink-soft">{inr(inv.amount_paid)} paid</span>
                )}
              </td>
              <td className="py-3.5 pr-4 text-right figures text-khata">
                {inv.interest_accrued > 0 ? inr(inv.interest_accrued, 2) : <span className="text-ink-soft">–</span>}
              </td>
              <td className="py-3.5 pr-4">
                <StatusStamp status={inv.status} daysOverdue={inv.days_overdue} />
              </td>
              <td className="py-3.5 text-[13px]">
                {inv.open_action ? (
                  <span className="font-medium text-[#8a5d06]">{ACTION_LABEL[inv.open_action]}</span>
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

  const statement = async (id: string, name: string) => {
    setBusy(`st:${id}`);
    try {
      const r = await api<{ confirm_url: string; balance: number }>(`/api/buyers/${id}/statement`, { body: {} });
      const url = new URL(r.confirm_url, window.location.origin);
      const link = `${window.location.origin}${url.pathname}`;
      await navigator.clipboard?.writeText(link).catch(() => {});
      toast.success(`Statement for ${name} created`, {
        description: `Balance ${inr(r.balance)}. Confirmation link copied.`,
        action: { label: "Open", onClick: () => window.open(link, "_blank") },
      });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const portal = async (id: string, name: string) => {
    setBusy(`portal:${id}`);
    try {
      const r = await api<{ token: string }>(`/api/buyers/${id}/portal`);
      const link = `${window.location.origin}/portal/${r.token}`;
      await navigator.clipboard?.writeText(link).catch(() => {});
      toast.success(`Portal link for ${name} copied`, {
        description: "Every open invoice from you, in one page the buyer can pay from.",
        action: { label: "Open", onClick: () => window.open(link, "_blank") },
      });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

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
    <section aria-labelledby="buyers-h">
      <h2 id="buyers-h" className="font-display text-[24px] text-ink">
        Buyers
      </h2>
      <p className="mt-1 text-[14px] text-ink-soft">Graded on how they have paid you: on time, late, broken promises.</p>
      <ul className="mt-5 divide-y divide-ink/10 border-y border-ink/10">
        {buyers.map((b) => (
          <li key={b.buyer_id} className="py-4">
            <div className="flex items-start gap-4">
              <Grade grade={b.score?.grade} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <p className="text-[15px] font-medium text-ink">{b.buyer_name}</p>
                  <p className="hand text-[18px] text-carbon figures">{inr(b.outstanding)}</p>
                </div>
                <p className="mt-0.5 text-[13px] text-ink-soft">
                  {b.invoices} {b.invoices === 1 ? "invoice" : "invoices"}
                  {b.max_days_overdue > 0 ? `, oldest ${b.max_days_overdue} days late` : ""}
                  {b.score ? `. Pays on average ${b.score.avg_days_late} days late` : ""}
                  {b.score?.broken_promises ? `, ${b.score.broken_promises} broken promises` : ""}.
                </p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <SmallButton onClick={() => statement(b.buyer_id, b.buyer_name)} busy={busy === `st:${b.buyer_id}`}>
                    Send statement of account
                  </SmallButton>
                  {b.max_days_overdue > 0 && (
                    <Link
                      href={`/app/buyers/${b.buyer_id}/odr`}
                      className="inline-flex h-7 items-center gap-1 rounded border border-ink/15 px-2 text-[12px] text-ink transition-colors hover:border-ink/40"
                    >
                      <Scale className="size-3" /> ODR application
                    </Link>
                  )}
                  <SmallButton onClick={() => portal(b.buyer_id, b.buyer_name)} busy={busy === `portal:${b.buyer_id}`}>
                    Copy buyer portal link
                  </SmallButton>
                  <SmallButton onClick={() => checkRisk(b.buyer_id)} busy={busy === `risk:${b.buyer_id}`}>
                    {busy === `risk:${b.buyer_id}` ? "Searching the web, up to 40 s" : "Check public web signals"}
                  </SmallButton>
                </div>
                {risk[b.buyer_id] && (
                  <p className="mt-3 rounded-[3px] bg-paper-2 px-3 py-2.5 text-[13px] leading-[1.6] text-ink">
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

function Forecast({ f }: { f: NonNullable<Dashboard["cash_forecast"]> }) {
  const pct = f.face_value > 0 ? Math.round((f.expected / f.face_value) * 100) : 0;
  return (
    <section aria-labelledby="forecast-h">
      <h2 id="forecast-h" className="font-display text-[24px] text-ink">
        Cash in the next {f.horizon_days} days
      </h2>
      <p className="mt-1 text-[14px] text-ink-soft">Each open invoice weighted by how that buyer has paid before.</p>
      <div className="mt-6">
        <p className="font-display text-[40px] leading-none text-stamp figures">
          <NumberFlow value={f.expected} locales="en-IN" format={money} />
        </p>
        <p className="mt-2 text-[13px] text-ink-soft figures">
          likely, out of {inr(f.face_value)} owed ({pct}%)
        </p>
        <div
          className="mt-5 h-3 w-full overflow-hidden rounded-full bg-ink/[0.08]"
          role="meter"
          aria-valuemin={0}
          aria-valuemax={f.face_value}
          aria-valuenow={f.expected}
          aria-label="Expected cash compared with the amount owed"
          title={`${inr(f.expected)} expected of ${inr(f.face_value)}`}
        >
          <div className="h-full rounded-full bg-stamp transition-[width] duration-700 ease-out" style={{ width: `${pct}%` }} />
        </div>
        <div className="mt-2 flex justify-between text-[12px] text-ink-soft">
          <span>Expected</span>
          <span>Owed</span>
        </div>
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
        className="inline-flex h-9 items-center gap-1.5 rounded-md bg-ink px-3 text-[13px] font-medium text-paper transition-[background-color,transform] hover:bg-ink/85 active:scale-[0.97]"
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
        <div className="absolute top-11 right-0 z-30 w-[min(92vw,380px)] rounded-[4px] border border-border bg-popover p-4 text-[14px] leading-[1.6] shadow-[0_20px_40px_-24px_rgb(28_35_64/0.5)] md:left-0 md:right-auto">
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

function Grade({ grade }: { grade?: string }) {
  const tone =
    grade === "A" ? "text-stamp border-stamp" : grade === "B" ? "text-carbon border-carbon" : grade === "C" ? "text-[#a8730c] border-haldi" : "text-khata border-khata";
  return (
    <span
      className={cn("flex size-10 shrink-0 items-center justify-center rounded-full border-2 font-display text-[18px]", grade ? tone : "border-ink/20 text-ink-soft")}
      aria-label={grade ? `Payment grade ${grade}` : "Not graded yet"}
    >
      {grade ?? "–"}
    </span>
  );
}

function ActionIcon({ action }: { action: string }) {
  const Icon = action === "voice_call" ? Mic : action === "demand_letter" ? FileText : Scale;
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-haldi/25 text-[#7a5205]">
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
      className="inline-flex h-7 items-center gap-1 rounded border border-ink/15 px-2 text-[12px] text-ink transition-colors hover:border-ink/40 disabled:opacity-60"
    >
      {busy && <Loader2 className="size-3 animate-spin" />}
      {children}
    </button>
  );
}

function EmptyLedger() {
  return (
    <div className="ruled margin-rule mt-4 rounded-[4px] bg-[#fbfcf7] py-14 pl-10 text-center">
      <p className="font-display text-[22px] text-ink">No invoices yet.</p>
      <p className="mt-2 text-[14px] text-ink-soft">Say your first sale out loud and Bakaya will write it up.</p>
      <Link href="/app/new" className="mt-5 inline-flex h-10 items-center gap-1.5 rounded-md bg-khata px-4 text-[14px] font-medium text-[#fbf6f2]">
        <Mic className="size-4" /> Speak a new sale
      </Link>
    </div>
  );
}

function LedgerSkeleton() {
  return (
    <div className="space-y-10" aria-busy>
      <div className="h-12 w-80 animate-pulse rounded bg-paper-2" />
      <div className="h-24 animate-pulse rounded bg-paper-2" />
      <div className="h-72 animate-pulse rounded bg-paper-2" />
    </div>
  );
}
