"use client";

import { cn } from "cn";
import { fmtDate } from "@/lib/client";
import { BuyerCredit } from "./buyer-credit";
import { Chip } from "./section";
import type { InvoiceDetail } from "./types";

const GRADE_TONE: Record<string, string> = { A: "text-stamp", B: "text-carbon", C: "text-haldi", D: "text-danger" };

export function BuyerPanel({ d }: { d: InvoiceDetail }) {
  const s = d.buyer_score;
  return (
    <div className="space-y-4">
      {s && (
        <div className="rounded-2xl border border-border bg-surface p-5 md:p-6">
          <h3 className="text-[15px] font-medium text-ink">How this buyer pays</h3>
          <div className="mt-4 flex items-center gap-4">
            <span
              className={cn("flex size-14 shrink-0 items-center justify-center rounded-xl bg-current/[0.08] text-[32px] leading-none font-medium tracking-[-0.04em]", GRADE_TONE[s.grade])}
              aria-label={`Grade ${s.grade}`}
            >
              {s.grade}
            </span>
            <div className="min-w-0 text-[13px] leading-[1.55] text-ink-soft figures">
              <p className="font-medium text-ink">
                Score {s.score} of 100
              </p>
              <p>
                {s.paid} of {s.invoices} invoices paid, {s.paid_on_time} on time
              </p>
              <p>
                {s.avg_days_late} days late on average · {s.open_overdue} overdue now
              </p>
              {s.broken_promises > 0 && <p className="text-danger">{s.broken_promises} broken {s.broken_promises === 1 ? "promise" : "promises"}</p>}
            </div>
          </div>
          <p className="mt-3 text-[12px] text-ink-soft">From your own history with this buyer only.</p>
        </div>
      )}

      <BuyerCredit key={`${d.invoice.buyer_id}/${d.today}/${d.invoice.balance}`} buyerId={d.invoice.buyer_id} />

      {d.buyer_deadlines.length > 0 && (
        <div className="rounded-2xl border border-border bg-surface p-5 md:p-6">
          <h3 className="text-[15px] font-medium text-ink">Dates that hurt the buyer</h3>
          <ul className="mt-3 divide-y divide-border">
            {d.buyer_deadlines.map((x) => (
              <li key={x.id} className="grid grid-cols-[84px_minmax(0,1fr)] gap-3 py-2.5">
                <div className="figures">
                  <p className="text-[13px] font-medium text-ink">{fmtDate(x.date)}</p>
                  <p className="text-[12px] text-ink-soft">{x.in_days === 0 ? "today" : `in ${x.in_days}d`}</p>
                </div>
                <p className="text-[13px] leading-snug text-ink-soft">
                  {x.label}
                  {x.nudged && <Chip tone="carbon" className="ml-1.5">Buyer told</Chip>}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {d.financing && (
        <div className="rounded-2xl border border-carbon/20 bg-carbon/[0.04] p-5 md:p-6">
          <h3 className="text-[15px] font-medium text-ink">{d.financing.title}</h3>
          <p className="mt-1.5 text-[13px] leading-[1.6] text-ink-soft">{d.financing.detail}</p>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-[13px] text-ink marker:text-carbon">
            {d.financing.checklist.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <p className="mt-2 text-[12px] text-ink-soft">{d.financing.note}</p>
        </div>
      )}
    </div>
  );
}
