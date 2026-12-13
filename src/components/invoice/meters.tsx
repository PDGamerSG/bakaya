"use client";

import NumberFlow from "@number-flow/react";
import { cn } from "cn";
import { fmtDate, inr } from "@/lib/client";
import type { InvoiceDetail } from "./types";

const money = { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 } as const;

/**
 * The page's one big moment: two meters side by side on one card.
 * Left, what the law adds to your claim. Right, what staying unpaid costs the buyer.
 */
export function Meters({ d }: { d: InvoiceDetail }) {
  const i = d.interest;
  const bc = d.buyer_cost;
  const buyerName = d.buyer?.name ?? d.invoice.buyer_name;

  return (
    <section
      aria-label="Interest and buyer cost"
      className="grid grid-cols-[minmax(0,1fr)] overflow-hidden rounded-2xl border border-border bg-surface md:grid-cols-2"
    >
      <div className="min-w-0 p-5 md:p-6">
        <p className="eyebrow">Estimated interest · s.16</p>
        <p className="mt-3 text-[30px] leading-none font-medium tracking-[-0.04em] text-ink figures md:text-[36px]">
          <NumberFlow value={i.interest} locales="en-IN" format={money} />
        </p>
        <p className="mt-3 text-[14px] text-ink figures">
          Total claim now <span className="font-medium">{inr(i.totalDue, 2)}</span>
          {i.daysOverdue > 0 && d.invoice.status !== "paid" && (
            <span className="text-ink-soft"> · grows about {inr((i.totalDue * i.monthlyRatePct) / 100)} a month</span>
          )}
        </p>
        <p className="mt-3 max-w-[30rem] text-[13px] leading-[1.6] text-ink-soft figures">
          {i.daysOverdue > 0 ? (
            <>
              {i.daysOverdue} days past due: {i.monthlyRests} monthly {i.monthlyRests === 1 ? "rest" : "rests"} and{" "}
              {i.extraDays} {i.extraDays === 1 ? "day" : "days"} at {i.monthlyRatePct}% a month. The annual rate is {i.annualRatePct}%, three times the RBI Bank Rate of {i.bankRatePct}%.
            </>
          ) : (
            <>Interest starts on the day after {fmtDate(i.dueDate)} at {i.annualRatePct}% a year, compounded monthly.</>
          )}
        </p>
        <p className="mt-2 text-[13px] text-ink-soft">{i.note}</p>
        {i.tranches && i.tranches.length > 1 && (
          <ul className="mt-3 space-y-1 text-[12px] text-ink-soft figures">
            {i.tranches.map((t, k) => (
              <li key={k}>
                {inr(t.amount)} until {fmtDate(t.until)}: {inr(t.interest, 2)}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 rounded-lg bg-paper px-2.5 py-1.5 font-mono text-[11.5px] leading-relaxed break-words text-ink-soft">{i.formula}</p>
      </div>

      <div className="min-w-0 border-t border-border p-5 md:border-t-0 md:border-l md:p-6">
        <p className="eyebrow">Payment and tax checks for {buyerName}</p>
        <p className="mt-3 text-[14px] text-ink">{bc.headline}</p>
        <ul className="mt-4 divide-y divide-border border-t border-border">
          {bc.items.map((x) => (
            <li key={x.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-2.5">
              <div className="min-w-0">
                <p className={cn("text-[13px] leading-snug", x.status === "not_applicable" ? "text-ink-soft/60 line-through" : "text-ink")}>
                  {x.label}
                </p>
                <p className="mt-0.5 text-[12px] leading-snug text-ink-soft">{x.basis}</p>
              </div>
              <div className="text-right">
                <p className="text-[13px] font-medium text-ink figures">{x.amount != null ? inr(x.amount) : "–"}</p>
                <p
                  className={cn(
                    "text-[12px]",
                    x.status === "now" ? "text-danger" : x.status === "upcoming" ? "text-ink-soft" : "text-ink-soft/60",
                  )}
                >
                  {x.status === "not_applicable" ? "Not estimated" : x.id === "s43bh" || x.id === "msme_form_1" ? "Check" : x.status === "now" ? "Now" : `From ${fmtDate(x.date)}`}
                </p>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[12px] text-ink-soft">{bc.note}</p>
      </div>
      {d.limitation && (
        <div className={cn("border-t border-border px-5 py-3 text-[13px] md:col-span-2 md:px-6", d.limitation.warn || d.limitation.expired ? "bg-danger/[0.05]" : "")}>
          <span className="font-medium text-ink">Time limit to claim: </span>
          <span className={d.limitation.warn || d.limitation.expired ? "text-danger" : "text-ink"}>
            {d.limitation.expired ? `time-barred since ${fmtDate(d.limitation.time_bar)}` : `${fmtDate(d.limitation.time_bar)} (${d.limitation.days_left} days)`}
          </span>
          <span className="text-ink-soft"> · {d.limitation.basis}. A part payment with a written trail (bank, UPI, cheque or a signed receipt) or a signed balance confirmation restarts it. Limitation Act, 1963; verify with counsel.</span>
          {d.limitation.note && <p className="mt-1 text-[12px] text-ink-soft">{d.limitation.note}</p>}
        </div>
      )}
    </section>
  );
}
