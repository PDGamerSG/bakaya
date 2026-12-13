"use client";

import Link from "next/link";
import { Bar, CartesianGrid, ComposedChart, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useBuyerData } from "../buyers/use-buyer-data";
import { inr } from "@/lib/client";
import type { CollectionReport } from "@/lib/reports";

const lakh = (n: number) => (Math.abs(n) >= 100000 ? `₹${(n / 100000).toFixed(1)}L` : `₹${Math.round(n / 1000)}k`);

function Kpi({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-[20px] border border-border bg-surface p-4 md:p-5">
      <p className="text-[12px] text-ink-soft">{label}</p>
      <p className="mt-2 text-[24px] leading-none tracking-[-0.03em] text-ink figures">{value}</p>
      {note && <p className="mt-2 text-[12px] text-ink-soft">{note}</p>}
    </div>
  );
}

export default function ReportsPage() {
  const { data, error } = useBuyerData<CollectionReport>("/api/reports");
  const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  return (
    <div className="space-y-6">
      <header>
        <p className="eyebrow">Reports</p>
        <h1 className="mt-2 text-[32px] leading-[1.05] tracking-[-0.045em] text-ink md:text-[40px]">Reports</h1>
        <p className="mt-2 text-[14px] text-ink-soft">Twelve months of collections from your own ledger. Every figure is computed in code from invoices and recorded payments.</p>
      </header>

      {error && <p className="text-[14px] text-khata">{error}</p>}
      {!data && !error && <div className="h-64 animate-pulse rounded-[20px] bg-paper-2" />}

      {data && (
        <>
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label="Collected (12 months)" value={`${inr(data.totals.collected)}`} note={`of ${inr(data.totals.invoiced)} invoiced`} />
            <Kpi label="Days sales outstanding" value={data.totals.dso_now === null ? "–" : `${data.totals.dso_now} days`} note={data.totals.dso_start !== null ? `was ${data.totals.dso_start} days at the start` : undefined} />
            <Kpi label="Paid on time" value={data.totals.on_time_pct === null ? "–" : `${data.totals.on_time_pct}%`} note="of invoices settled in the period" />
            <Kpi label="Top 3 buyers" value={`${data.totals.top3_share_pct}%`} note={`of ${inr(data.totals.open_now)} still owed`} />
          </section>

          <section className="rounded-[20px] border border-border bg-surface p-4 md:p-6">
            <h2 className="text-[16px] font-semibold text-ink">Invoiced and collected each month</h2>
            <p className="mt-1 text-[13px] text-ink-soft">Bars are money; the line is what was still owed at month end.</p>
            <div className="mt-4 h-[280px]">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <ComposedChart data={data.months} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} />
                  <YAxis tickFormatter={lakh} tickLine={false} axisLine={false} fontSize={12} width={56} />
                  <Tooltip formatter={(v) => `${inr(Number(v))}`} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="invoiced" name="Invoiced" fill="var(--ink)" maxBarSize={28} radius={[4, 4, 0, 0]} isAnimationActive={!reduce} />
                  <Bar dataKey="collected" name="Collected" fill="var(--khata)" maxBarSize={28} radius={[4, 4, 0, 0]} isAnimationActive={!reduce} />
                  <Line dataKey="receivables_end" name="Still owed" stroke="var(--haldi)" strokeWidth={2} dot={false} isAnimationActive={!reduce} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-[20px] border border-border bg-surface p-4 md:p-6">
              <h2 className="text-[16px] font-semibold text-ink">DSO and collection effectiveness</h2>
              <p className="mt-1 text-[13px] text-ink-soft">Lower DSO and higher CEI are better.</p>
              <div className="mt-4 h-[220px]">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <LineChart data={data.months} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="var(--border)" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} />
                    <YAxis tickLine={false} axisLine={false} fontSize={12} width={36} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Line dataKey="dso" name="DSO (days)" stroke="var(--ink)" strokeWidth={2} connectNulls isAnimationActive={!reduce} />
                    <Line dataKey="cei" name="CEI (%)" stroke="var(--khata)" strokeWidth={2} connectNulls isAnimationActive={!reduce} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="rounded-[20px] border border-border bg-surface p-4 md:p-6">
              <h2 className="text-[16px] font-semibold text-ink">Who holds your money</h2>
              <p className="mt-1 text-[13px] text-ink-soft">Share of the principal still owed today.</p>
              <ul className="mt-4 space-y-3">
                {data.top_buyers.map((b) => (
                  <li key={b.buyer_id}>
                    <div className="flex items-baseline justify-between gap-3 text-[14px]">
                      <Link href={`/app/buyers/${b.buyer_id}`} className="truncate text-ink hover:underline">{b.name}</Link>
                      <span className="shrink-0 text-ink-soft figures">{inr(b.open)} · {b.share_pct}%</span>
                    </div>
                    <div className="mt-1.5 h-1.5 rounded-full bg-paper-2">
                      <div className="h-full rounded-full bg-khata" style={{ width: `${b.share_pct}%` }} />
                    </div>
                  </li>
                ))}
                {!data.top_buyers.length && <li className="text-[14px] text-ink-soft">Nothing is owed right now.</li>}
              </ul>
              {data.totals.interest_recovered > 0 && (
                <p className="mt-5 text-[13px] text-ink-soft">s.16 interest recovered in the period: <span className="text-ink figures">{inr(data.totals.interest_recovered)}</span></p>
              )}
            </div>
          </section>

          <section tabIndex={0} className="overflow-x-auto rounded-[20px] border border-border bg-surface">
            <table className="w-full min-w-[640px] text-[13px]">
              <thead className="text-left text-ink-soft">
                <tr className="border-b border-border">
                  {["Month", "Invoiced", "Collected", "Credits", "Owed at end", "Overdue at end", "DSO", "CEI", "On time"].map((h) => (
                    <th key={h} className="px-4 py-3 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="figures">
                {data.months.map((m) => (
                  <tr key={m.month} className="border-b border-border last:border-0">
                    <td className="px-4 py-2.5 text-ink">{m.label}</td>
                    <td className="px-4 py-2.5">{inr(m.invoiced)}</td>
                    <td className="px-4 py-2.5">{inr(m.collected)}</td>
                    <td className="px-4 py-2.5">{m.credited ? `${inr(m.credited)}` : "–"}</td>
                    <td className="px-4 py-2.5">{inr(m.receivables_end)}</td>
                    <td className="px-4 py-2.5">{inr(m.overdue_end)}</td>
                    <td className="px-4 py-2.5">{m.dso ?? "–"}</td>
                    <td className="px-4 py-2.5">{m.cei === null ? "–" : `${m.cei}%`}</td>
                    <td className="px-4 py-2.5">{m.on_time_pct === null ? "–" : `${m.on_time_pct}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <ul className="space-y-1 text-[12px] text-ink-soft">
            {data.notes.map((n) => <li key={n}>{n}</li>)}
          </ul>
        </>
      )}
    </div>
  );
}
