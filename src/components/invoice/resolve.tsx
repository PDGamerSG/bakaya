"use client";

import { useState } from "react";
import { Handshake, ShieldAlert } from "lucide-react";
import { api, fmtDate, inr } from "@/lib/client";
import { ActionButton, Chip, fieldClass } from "./section";
import type { InvoiceDetail } from "./types";

type RunFn = <T>(key: string, fn: () => Promise<T>, success?: string | ((r: T) => string | null)) => Promise<T | undefined>;

const CATEGORY: Record<string, string> = {
  quality: "Quality of goods",
  short_supply: "Short supply",
  price_mismatch: "Price or rate",
  not_received: "Not received",
  duplicate_invoice: "Duplicate invoice",
  other: "Other",
};

/** Settlement offer: waive some interest if the buyer pays by a date. One tap for the buyer on the pay page. */
export function OfferPanel({ d, busy, run }: { d: InvoiceDetail; busy: string | null; run: RunFn }) {
  const inv = d.invoice;
  const offer = inv.offer;
  const live = offer?.status === "open" && offer.pay_by >= d.today;
  if (inv.status === "paid" && !inv.interest_settled) return null;
  return (
    <div className="rounded-2xl border border-border bg-surface p-5 md:p-6">
      <h3 className="flex items-center gap-2 text-[15px] font-medium text-ink">
        <Handshake className="size-4 text-ink-soft" aria-hidden /> Settlement offer
      </h3>
      {inv.interest_settled && (
        <p className="mt-2 text-[13px] text-stamp">
          Settled on {fmtDate(inv.interest_settled.on)}: {inr(inv.interest_settled.received)} interest received, {inr(inv.interest_settled.waived)} waived.
        </p>
      )}
      {live && offer && (
        <div className="mt-3 rounded-xl border border-stamp/20 bg-stamp/[0.05] px-3.5 py-3">
          <p className="text-[14px] text-ink">
            Offered {inr(offer.amount)} by {fmtDate(offer.pay_by)}, waiving {inr(offer.interest_waived)}.
          </p>
          <p className="mt-0.5 text-[12px] text-ink-soft">Reminders and escalation wait until then. The buyer can accept on their pay page.</p>
          <ActionButton tone="ghost" className="mt-2 h-8 text-[13px]" busy={busy === "offer-withdraw"} onClick={() => run("offer-withdraw", () => api(`/api/invoices/${inv.id}/offer`, { body: { action: "withdraw" } }), "Offer withdrawn")}>
            Withdraw offer
          </ActionButton>
        </div>
      )}
      {offer && !live && offer.status !== "accepted" && <p className="mt-2 text-[12px] text-ink-soft">Last offer {offer.status === "open" ? "lapsed" : offer.status} ({fmtDate(offer.pay_by)}).</p>}
      {!live && d.settlement && inv.status !== "disputed" && (
        <>
          <p className="mt-1 text-[13px] text-ink-soft figures">Full claim today {inr(d.settlement.full_claim, 2)}. Pick an offer to send:</p>
          <ul className="mt-3 space-y-2">
            {d.settlement.options
              .filter((o) => o.id !== "full")
              .map((o) => (
                <li key={o.id} className="rounded-xl border border-border bg-surface px-3.5 py-3 transition-colors hover:border-ink/20">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-[13px] text-ink">{o.label}</p>
                    <p className="text-[14px] font-medium tracking-[-0.01em] text-ink figures">{inr(o.amount)}</p>
                  </div>
                  <p className="mt-0.5 text-[12px] text-ink-soft">
                    {o.pay_by ? `Pay by ${fmtDate(o.pay_by)} · ` : ""}You give up {o.waives}
                  </p>
                  <ActionButton
                    tone="ghost"
                    className="mt-2 h-8 text-[13px]"
                    busy={busy === `offer-${o.id}`}
                    onClick={() => {
                      if (!window.confirm(`Send this offer to the buyer? If they pay ${inr(o.amount)} by ${fmtDate(o.pay_by)}, you give up ${o.waives}.`)) return;
                      void run(`offer-${o.id}`, () => api(`/api/invoices/${inv.id}/offer`, { body: { option: o.id } }), "Offer sent in the buyer's language");
                    }}
                  >
                    Send this offer
                  </ActionButton>
                </li>
              ))}
          </ul>
          <p className="mt-2 text-[12px] leading-snug text-ink-soft">{d.settlement.note}</p>
        </>
      )}
    </div>
  );
}

/** Disputes pause the ladder. The owner records one, or decides: resume, credit note, escalate to ODR, withdrawn. */
export function DisputePanel({ d, busy, run }: { d: InvoiceDetail; busy: string | null; run: RunFn }) {
  const inv = d.invoice;
  const dispute = inv.dispute;
  const [credit, setCredit] = useState("");
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  if (inv.status === "paid") return null;
  const post = (key: string, body: object, msg: string) => run(key, () => api(`/api/invoices/${inv.id}/dispute`, { body }), msg);

  return (
    <div className="rounded-2xl border border-border bg-surface p-5 md:p-6">
      <h3 className="flex items-center gap-2 text-[15px] font-medium text-ink">
        <ShieldAlert className="size-4 text-ink-soft" aria-hidden /> Dispute
      </h3>
      {inv.status === "disputed" ? (
        <div className="mt-3 space-y-3">
          <div className="rounded-xl border border-haldi/25 bg-haldi/[0.06] px-3.5 py-3">
            <p className="text-[14px] text-ink">
              <Chip tone="haldi">{CATEGORY[dispute?.category ?? "other"] ?? dispute?.category}</Chip>{" "}
              raised {dispute?.raised_on ? fmtDate(dispute.raised_on) : ""} {dispute?.channel ? `via ${dispute.channel.replace("_", " ")}` : ""}
            </p>
            {dispute?.reason && <p className="mt-1.5 text-[13px] text-ink">“{dispute.reason}”</p>}
            <p className="mt-1.5 text-[12px] text-ink-soft">
              {dispute?.resolution === "escalated" ? "Escalated: the ODR step is ready." : "Reminders and calls are paused. Interest under s.16 keeps running."}
            </p>
          </div>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note for the record (optional)" className={fieldClass} aria-label="Note" />
          <div className="flex flex-wrap gap-2">
            <ActionButton tone="ink" className="h-8 text-[13px]" busy={busy === "d-resume"} onClick={() => post("d-resume", { action: "resume", note: note || null }, "Dispute closed. The ladder resumes.")}>
              Claim does not hold
            </ActionButton>
            <ActionButton tone="ghost" className="h-8 text-[13px]" busy={busy === "d-withdrawn"} onClick={() => post("d-withdrawn", { action: "withdrawn", note: note || null }, "Marked withdrawn by the buyer")}>
              Buyer withdrew it
            </ActionButton>
            <ActionButton tone="ghost" className="h-8 text-[13px]" busy={busy === "d-escalate"} onClick={() => post("d-escalate", { action: "escalate", note: note || null }, "Escalated. The ODR step is ready.")}>
              Escalate to ODR
            </ActionButton>
          </div>
          <div className="flex gap-2">
            <input value={credit} onChange={(e) => setCredit(e.target.value)} inputMode="decimal" placeholder="Credit note ₹" className={fieldClass} aria-label="Credit note amount" />
            <ActionButton
              tone="stamp"
              className="h-10 shrink-0 text-[13px]"
              busy={busy === "d-credit"}
              disabled={!(Number(credit) > 0)}
              onClick={() => post("d-credit", { action: "credit_note", amount: Number(credit), note: note || null }, `Credit note of ${inr(Number(credit))} issued. No interest on it.`)}
            >
              Issue credit note
            </ActionButton>
          </div>
        </div>
      ) : (
        <div className="mt-2">
          {dispute?.status === "resolved" && (
            <p className="mb-2 text-[12px] text-ink-soft">
              Last dispute ({CATEGORY[dispute.category] ?? dispute.category}) closed {dispute.resolved_on ? fmtDate(dispute.resolved_on) : ""}: {dispute.resolution?.replace("_", " ")}
              {dispute.credit_amount ? `, credit ${inr(dispute.credit_amount)}` : ""}.
            </p>
          )}
          <p className="text-[13px] text-ink-soft">Buyer complained by phone? Record it to pause reminders.</p>
          <div className="mt-2 flex gap-2">
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What the buyer said" className={fieldClass} aria-label="Dispute reason" />
            <ActionButton tone="ghost" className="h-10 shrink-0 text-[13px]" busy={busy === "d-open"} disabled={reason.trim().length < 2} onClick={() => post("d-open", { action: "open", reason }, "Dispute recorded. Reminders paused.")}>
              Record
            </ActionButton>
          </div>
        </div>
      )}
    </div>
  );
}
