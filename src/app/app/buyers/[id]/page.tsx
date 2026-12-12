"use client";

import { ArrowLeft, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { cn } from "cn";
import { BuyerActions, Grade } from "@/components/app/buyer-actions";
import { StatusStamp } from "@/components/brand/stamp";
import { BuyerCredit } from "@/components/invoice/buyer-credit";
import type { BuyerOverview } from "@/lib/buyer-workspace";
import { fmtDate, inr, LANG_NAME } from "@/lib/client";
import { useBuyerData } from "../use-buyer-data";

const card = "min-w-0 rounded-[20px] border border-border bg-surface p-5 md:p-6";
const heading = "text-[18px] font-medium tracking-[-0.025em] text-ink";
const percent = (share: number | null) => share == null ? "–" : `${Math.round(share * 100)}%`;

export default function BuyerPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, refresh } = useBuyerData<BuyerOverview>(`/api/buyers/${encodeURIComponent(id)}/overview`);
  const back = (
    <Link className="inline-flex items-center gap-1.5 text-[14px] text-ink-soft hover:text-carbon" href="/app/buyers">
      <ArrowLeft className="size-4" /> All buyers
    </Link>
  );
  if (!data) return (
    <div className="space-y-6 text-[14px] text-ink-soft">
      {back}
      <p>{error ? <>{error} <button onClick={refresh} className="text-carbon underline">Try again</button></> : "Loading buyer…"}</p>
    </div>
  );

  const { buyer, profile, invoices, timeline } = data;
  const { promises } = profile;
  return (
    <div className="space-y-6">
      <header>
        {back}
        <div className="mt-4 flex items-center gap-3">
          <Grade grade={profile.grade} />
          <h1 className="text-[32px] leading-[1.05] tracking-[-0.045em] wrap-anywhere text-ink md:text-[40px]">{buyer.name}</h1>
        </div>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[14px] wrap-anywhere text-ink-soft">
          <span>{buyer.contact_name || "No contact name"}</span>
          {buyer.phone ? <a href={`tel:${buyer.phone}`} className="text-carbon hover:underline">{buyer.phone}</a> : <span>No phone number</span>}
          <span>GSTIN <span className="font-mono text-[13px]">{buyer.gstin || "Not recorded"}</span></span>
          <span>{buyer.state || "State unknown"}</span>
          <span>{LANG_NAME[buyer.language] ?? buyer.language}</span>
        </div>
        <BuyerActions id={buyer.id} name={buyer.name} overdue={profile.overdue > 0} />
      </header>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {[
          ["Balance", inr(profile.balance, 2), "Open principal"],
          ["Overdue", inr(profile.overdue, 2), profile.oldest_days_late ? `Oldest · ${profile.oldest_days_late}d late` : "Nothing past due"],
          ["Interest so far", inr(profile.interest_accrued, 2), "On open invoices"],
          ["Avg. days late", profile.avg_days_late ?? "–", "Settled invoices"],
          ["On time", percent(profile.on_time_share), "Settled invoices"],
        ].map(([label, value, note], i) => (
          <div key={label} className={cn("rounded-2xl border p-4", i === 0 ? "col-span-2 border-transparent bg-khata-deep text-white sm:col-span-1" : "border-border bg-surface text-ink")}>
            <dt className={cn("text-[13px]", i ? "text-ink-soft" : "text-white/70")}>{label}</dt>
            <dd className="mt-3 text-[20px] leading-tight font-medium tracking-[-0.04em] wrap-anywhere figures">{value}</dd>
            <dd className={cn("mt-2 text-[12px]", i ? "text-ink-soft" : "text-white/70")}>{note}</dd>
          </div>
        ))}
      </dl>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          <section className={card}>
            <h2 className={heading}>Days late by invoice</h2>
            <p className="mt-1 text-[13px] text-ink-soft">By issue date. Open invoices show days overdue so far.</p>
            <PaymentChart series={profile.series} />
          </section>
          <InvoiceList invoices={invoices} />
        </div>
        <div className="min-w-0 space-y-6">
          <section className={card}>
            <h2 className={heading}>Payment history</h2>
            <dl className="mt-4 space-y-2 text-[13px] figures [&_div]:flex [&_div]:justify-between [&_dt]:text-ink-soft">
              <div><dt>Payment score</dt><dd>{profile.score == null ? "Not graded" : `${profile.score}/100`}</dd></div>
              <div><dt>Settled invoices</dt><dd>{profile.settled_count} of {invoices.length}</dd></div>
              <div><dt>Promises made</dt><dd>{promises.made}</dd></div>
              <div><dt>Kept / broken</dt><dd>{promises.kept} / {promises.broken}</dd></div>
              <div><dt>Open disputes</dt><dd>{profile.open_disputes}</dd></div>
              <div><dt>Last contact</dt><dd>{fmtDate(profile.last_contact)}</dd></div>
            </dl>
          </section>
          <BuyerCredit key={`${buyer.id}:${profile.as_of}`} buyerId={buyer.id}
            initialCredit={{ ...profile.credit, network_signal: profile.network_signal, credit_days: buyer.credit_days }} />
        </div>
      </div>
      <Timeline entries={timeline} />
    </div>
  );
}

function PaymentChart({ series }: { series: BuyerOverview["profile"]["series"] }) {
  if (!series.length) return <p className="mt-6 text-[14px] text-ink-soft">No invoices to chart yet.</p>;
  return (
    <>
      <div className="my-4 flex gap-4 text-[12px] text-ink-soft">
        <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-khata" />Settled</span>
        <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-haldi" />Open</span>
      </div>
      <ResponsiveContainer width="100%" height={215} minWidth={0}>
        <BarChart data={series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="invoice_date" tickFormatter={(date) => fmtDate(date).slice(0, -5)} tickLine={false} axisLine={false} fontSize={11} minTickGap={16} />
          <YAxis allowDecimals={false} width={30} tickLine={false} axisLine={false} fontSize={11} />
          <Tooltip cursor={{ fill: "var(--paper-2)" }} content={({ active, payload }) => {
            const point = payload?.[0]?.payload;
            if (!active || !point) return null;
            return (
              <div className="rounded-xl border border-border bg-surface p-3 text-[12px] shadow-sm">
                <p className="font-medium">{point.number} · {inr(point.amount, 2)}</p>
                <p>{fmtDate(point.invoice_date)}</p>
                <p>{point.days_late != null ? `Settled · ${point.days_late} days late` : `Open · ${point.days_overdue_so_far} days overdue`}</p>
              </div>
            );
          }} />
          <Bar stackId="days" dataKey="days_late" name="Settled" fill="var(--khata)" maxBarSize={36} radius={[5, 5, 0, 0]} />
          <Bar stackId="days" dataKey="days_overdue_so_far" name="Open" fill="var(--haldi)" maxBarSize={36} radius={[5, 5, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </>
  );
}

function InvoiceList({ invoices }: Pick<BuyerOverview, "invoices">) {
  return (
    <section className={card}>
      <h2 className={heading}>Invoices · {invoices.length}</h2>
      {!invoices.length && <p className="mt-3 text-[14px] text-ink-soft">No invoices yet.</p>}
      <ul className="mt-2 divide-y divide-border">
        {invoices.map((i) => (
          <li key={i.id}>
            <Link href={`/app/invoices/${i.id}`} className="flex flex-wrap items-center justify-between gap-2 py-3 text-[14px] text-ink hover:text-carbon">
              <span className="min-w-0 flex-1">
                <span className="font-mono text-[13px] wrap-anywhere">{i.number}</span>
                <span className="mt-1 block text-[12px] text-ink-soft">Due {fmtDate(i.due_date)}</span>
              </span>
              <StatusStamp status={i.status} daysOverdue={i.days_overdue} />
              <span className="w-full text-right figures sm:w-36">
                {inr(i.total, 2)}
                <span className="block text-[12px] text-ink-soft">{i.status === "paid" ? `Settled ${fmtDate(i.paid_at)}` : `${inr(i.balance, 2)} open`}</span>
              </span>
              <ArrowUpRight className="hidden size-4 sm:block" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Timeline({ entries }: { entries: BuyerOverview["timeline"] }) {
  const [limit, setLimit] = useState(12);
  return (
    <section className={card}>
      <h2 className={heading}>Timeline</h2>
      {!entries.length && <p className="mt-3 text-[14px] text-ink-soft">No activity recorded yet.</p>}
      <ol className="mt-3 divide-y divide-border">
        {entries.slice(0, limit).map((e, i) => (
          <li key={i} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-3 text-[13px]">
            <time dateTime={e.at} className="w-24 text-ink-soft figures">{fmtDate(e.at.slice(0, 10))}</time>
            <span className="order-last w-full text-ink sm:order-none sm:flex-1">{e.line}</span>
            <Link className="ml-auto font-mono text-[12px] wrap-anywhere text-carbon hover:underline" href={`/app/invoices/${e.invoice_id}`}>{e.number}</Link>
          </li>
        ))}
      </ol>
      {limit < entries.length && (
        <button className="mt-3 rounded-full border border-border px-4 py-2 text-[13px] hover:border-ink/25" onClick={() => setLimit(limit + 12)}>
          Show older activity
        </button>
      )}
    </section>
  );
}
