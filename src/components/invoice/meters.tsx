"use client";

import NumberFlow from "@number-flow/react";
import { cn } from "cn";
import { fmtDate, inr } from "@/lib/client";
import type { InvoiceDetail } from "./types";

const money = { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 } as const;

/**
 * The page's one big moment: two meters on one ledger sheet.
 * Left, what the law adds to your claim. Right, what staying unpaid costs the buyer.
 */
export function Meters({ d }: { d: InvoiceDetail }) {
  const i = d.interest;
  const bc = d.buyer_cost;
  const buyerName = d.buyer?.name ?? d.invoice.buyer_name;
  const nowItems = bc.items.filter((x) => x.status === "now" && x.amount);
  const buyerNow = nowItems.reduce((s, x) => s + (x.amount ?? 0), 0);
  const upcoming = bc.items.filter((x) => x.status === "upcoming" && x.amount);

  return (
    <section
      aria-label="Interest and buyer cost"
      className="margin-rule grid overflow-hidden rounded-[4px] bg-[#fbfcf7] shadow-[0_1px_0_rgb(28_35_64/0.05),0_28px_56px_-36px_rgb(28_35_64/0.45)] md:grid-cols-2"
    >
      <div className="py-7 pr-6 pl-10 md:pr-8 md:pl-12">
        <p className="text-[14px] text-ink-soft">Interest owed to you under s.16</p>
        <p className="mt-2 font-display text-[48px] leading-none text-khata figures">
          <NumberFlow value={i.interest} locales="en-IN" format={money} />
        </p>
        <p className="mt-3 text-[14px] text-ink figures">
          Total claim now <span className="font-semibold">{inr(i.totalDue, 2)}</span>
          {i.daysOverdue > 0 && d.invoice.status !== "paid" && (
            <span className="text-ink-soft"> · grows about {inr((i.totalDue * i.monthlyRatePct) / 100)} a month</span>
          )}
        </p>
        <p className="mt-3 max-w-[30rem] text-[13px] leading-[1.6] text-ink-soft figures">
          {i.daysOverdue > 0 ? (
            <>
              {i.daysOverdue} days past due: {i.monthlyRests} monthly {i.monthlyRests === 1 ? "rest" : "rests"} and{" "}
              {i.extraDays} {i.extraDays === 1 ? "day" : "days"} at {i.monthlyRatePct}% a month, three times the RBI bank rate of{" "}
              {i.bankRatePct}%.
            </>
          ) : (
            <>Interest starts on the day after {fmtDate(i.dueDate)} at {i.annualRatePct}% a year, compounded monthly.</>
          )}
        </p>
        {i.tranches && i.tranches.length > 1 && (
          <ul className="mt-3 space-y-1 text-[12px] text-ink-soft figures">
            {i.tranches.map((t, k) => (
              <li key={k}>
                {inr(t.amount)} until {fmtDate(t.until)}: {inr(t.interest, 2)}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 font-mono text-[12px] text-ink-soft">{i.formula}</p>
      </div>

      <div className="border-t border-ink/10 py-7 pr-6 pl-10 md:border-t-0 md:border-l md:pr-8 md:pl-8">
        <p className="text-[14px] text-ink-soft">What staying unpaid costs {buyerName}</p>
        <p className="mt-2 font-display text-[48px] leading-none text-carbon figures">
          <NumberFlow value={buyerNow} locales="en-IN" format={money} />
        </p>
        <p className="mt-3 text-[14px] text-ink">{bc.headline}</p>
        <ul className="mt-4 divide-y divide-ink/8">
          {bc.items.map((x) => (
            <li key={x.id} className="grid grid-cols-[1fr_auto] gap-3 py-2">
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
                    x.status === "now" ? "text-khata" : x.status === "upcoming" ? "text-ink-soft" : "text-ink-soft/60",
                  )}
                >
                  {x.status === "now" ? "Now" : x.status === "upcoming" ? `From ${fmtDate(x.date)}` : "Does not apply"}
                </p>
              </div>
            </li>
          ))}
        </ul>
        {upcoming.length > 0 && (
          <p className="mt-3 text-[12px] text-ink-soft">
            {upcoming.length} more {upcoming.length === 1 ? "cost starts" : "costs start"} later if the invoice stays unpaid.
          </p>
        )}
      </div>
    </section>
  );
}
