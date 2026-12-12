"use client";

import Link from "next/link";
import NumberFlow from "@number-flow/react";
import { ChevronLeft, Copy, ExternalLink, FileText, Scale } from "lucide-react";
import { toast } from "sonner";
import { StatusStamp } from "@/components/brand/stamp";
import { ACTION_LABEL, fmtDate, inr, LANG_NAME } from "@/lib/client";
import { ActionButton, actionClass } from "./section";
import type { InvoiceDetail } from "./types";

const ACTION_TARGET: Record<string, string> = {
  voice_call: "#call",
  demand_letter: "#letter",
  odr_packet: "packet",
};

/** Path part of the pay URL, so the link works on whichever host serves the app. */
export function payPath(url: string) {
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
}

export function InvoiceHeader({ d }: { d: InvoiceDetail }) {
  const inv = d.invoice;
  const buyer = d.buyer;
  const path = payPath(inv.pay_url);

  const copy = async () => {
    const full = `${window.location.origin}${path}`;
    try {
      await navigator.clipboard.writeText(full);
      toast.success("Pay link copied", { description: full });
    } catch {
      toast.error("Could not copy. Select the link and copy it yourself.");
    }
  };

  const overdue = inv.days_overdue > 0 && inv.status !== "paid";
  // The detail endpoint may not carry open_action; fall back to the first ladder step waiting on the owner.
  const openAction =
    inv.open_action ??
    ((d.ladder.find((s) => s.status === "ready" || s.status === "awaiting_approval")?.stage ?? null) as typeof inv.open_action);
  const target = openAction ? ACTION_TARGET[openAction] : null;

  return (
    <header>
      <Link href="/app" className="inline-flex items-center gap-1 text-[14px] text-ink-soft transition-colors hover:text-ink">
        <ChevronLeft className="size-4" aria-hidden /> Ledger
      </Link>

      <div className="mt-5 grid gap-8 lg:grid-cols-[1fr_auto] lg:items-end">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-[13px] text-ink-soft">{inv.number}</span>
            <StatusStamp status={inv.status} daysOverdue={inv.days_overdue} />
            {inv.promise_date && inv.status === "promised" && (
              <span className="text-[13px] text-carbon">Promised for {fmtDate(inv.promise_date)}</span>
            )}
          </div>
          <h1 className="mt-3 font-display text-[36px] leading-[1.05] tracking-[-0.015em] text-ink md:text-[44px]">
            {buyer?.name ?? inv.buyer_name}
          </h1>
          <p className="mt-2 text-[15px] text-ink-soft">
            {[buyer?.contact_name, buyer?.address, buyer?.phone].filter(Boolean).join(" · ")}
            {buyer && <> · reads {LANG_NAME[buyer.language] ?? buyer.language}</>}
          </p>
        </div>

        <div className="lg:text-right">
          <p className="text-[13px] text-ink-soft">{inv.status === "paid" ? "Paid in full" : "Balance due"}</p>
          <p className={`font-display text-[44px] leading-none figures ${overdue ? "text-khata" : "text-ink"}`}>
            <NumberFlow value={inv.status === "paid" ? inv.total : inv.balance} locales="en-IN" format={{ style: "currency", currency: "INR", maximumFractionDigits: 0 }} />
          </p>
          <p className="mt-2 text-[13px] text-ink-soft figures">
            {inv.amount_paid > 0 && inv.status !== "paid" ? `${inr(inv.amount_paid)} paid of ${inr(inv.total)}` : `Invoice total ${inr(inv.total)}`}
          </p>
        </div>
      </div>

      <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-ink/12 py-4 sm:grid-cols-4">
        <Fact label="Invoice date" value={fmtDate(inv.invoice_date)} />
        <Fact label="Goods accepted" value={fmtDate(inv.acceptance_date)} />
        <Fact label="Due date" value={fmtDate(inv.due_date)} hint={d.due_rule} />
        <Fact
          label={inv.status === "paid" ? "Paid on" : overdue ? "Past due" : "Due in"}
          value={
            inv.status === "paid"
              ? fmtDate(inv.paid_at)
              : overdue
                ? `${inv.days_overdue} ${inv.days_overdue === 1 ? "day" : "days"}`
                : `${Math.max(0, inv.days_to_due)} ${inv.days_to_due === 1 ? "day" : "days"}`
          }
          tone={overdue ? "khata" : undefined}
        />
      </dl>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        {openAction && target && inv.status !== "paid" && (
          target.startsWith("#") ? (
            <a href={target} className={actionClass("khata")}>
              {ACTION_LABEL[openAction]}
            </a>
          ) : (
            <Link href={`/app/invoices/${inv.id}/packet`} className={actionClass("khata")}>
              {ACTION_LABEL[openAction]}
            </Link>
          )
        )}
        <ActionButton tone="ghost" onClick={copy}>
          <Copy aria-hidden /> Copy pay link
        </ActionButton>
        <a href={path} target="_blank" rel="noopener noreferrer" className={actionClass("ghost")}>
          <ExternalLink aria-hidden /> Buyer&apos;s pay page
        </a>
        <a href={`/api/invoices/${inv.id}/print`} target="_blank" rel="noopener noreferrer" className={actionClass("ghost")}>
          <FileText aria-hidden /> Print invoice
        </a>
        <Link href={`/app/invoices/${inv.id}/packet`} className={actionClass("ghost")}>
          <FileText aria-hidden /> Open ODR packet
        </Link>
        <Link href={`/app/buyers/${inv.buyer_id}/odr`} className={actionClass("ghost")}>
          <Scale aria-hidden /> ODR application for this buyer
        </Link>
      </div>
    </header>
  );
}

function Fact({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "khata" }) {
  return (
    <div>
      <dt className="text-[12px] text-ink-soft">{label}</dt>
      <dd className={`mt-0.5 text-[16px] font-medium figures ${tone === "khata" ? "text-khata" : "text-ink"}`}>{value}</dd>
      {hint && <dd className="mt-0.5 text-[12px] leading-snug text-ink-soft">{hint}</dd>}
    </div>
  );
}
