"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api, inr } from "@/lib/client";
import type { PayData } from "@/lib/pay-page";
import { useBuyerText } from "./buyer-frame";

type Invoice = PayData["invoice"];

export function OfferBanners({ inv, busy, pay }: {
  inv: Invoice;
  busy: boolean;
  pay: (body: { accept_offer: true } | { take_discount: true }) => void;
}) {
  const { text, date } = useBuyerText();
  const { offer, early_discount: early } = inv;
  const button = "mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full px-3 py-2 text-[15px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60";
  return (
    <>
      {offer && inv.dispute?.status !== "open" && (
        <div className="mt-4 rounded-2xl border border-stamp/25 bg-stamp/[0.05] p-5">
          <p className="text-[15px] font-medium text-ink">{text("offer")}</p>
          <p className="mt-1 text-sm leading-relaxed text-ink">
            {text("terms", { amount: inr(offer.amount), date: date(offer.pay_by), waived: inr(offer.interest_waived) })}
          </p>
          <button type="button" onClick={() => pay({ accept_offer: true })} disabled={busy} className={`${button} bg-stamp`}>
            {text("accept", { amount: inr(offer.amount) })}
          </button>
        </div>
      )}
      {early && (
        <div className="mt-4 rounded-2xl border border-carbon/25 bg-carbon/[0.05] p-5">
          <p className="text-[15px] leading-relaxed font-medium text-ink">
            {text("early", { date: date(early.pay_by), pct: early.pct, amount: inr(early.amount_off) })}
          </p>
          <button type="button" onClick={() => pay({ take_discount: true })} disabled={busy} className={`${button} bg-carbon`}>
            {text("pay", { amount: inr(early.pay_amount) })}
          </button>
        </div>
      )}
    </>
  );
}

const CATEGORIES = ["quality", "short_supply", "price_mismatch", "not_received", "duplicate_invoice", "other"] as const;

/** Raise an issue with the invoice: pauses reminders until the supplier responds. */
export function DisputeBox({ token, dispute, onChange }: { token: string; dispute: Invoice["dispute"]; onChange: () => void }) {
  const { text, date } = useBuyerText();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState("quality");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  if (dispute?.status === "open") {
    return (
      <p className="mt-6 rounded-xl border border-haldi/30 bg-haldi/[0.06] px-4 py-3 text-[14px] text-ink">
        {date(dispute.raised_on)} · {text("held")}
      </p>
    );
  }
  const send = async () => {
    setBusy(true);
    try {
      await api(`/api/pay/${token}/dispute`, { body: { category, reason } });
      toast.success(text("held"));
      setOpen(false);
      onChange();
    } catch {
      toast.error(text("error"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-6">
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="text-[14px] text-ink-soft underline underline-offset-4 hover:text-ink">
          {text("issue")}
        </button>
      ) : (
        <div className="space-y-3 rounded-2xl border border-border bg-surface p-5">
          <label className="block text-[15px] font-medium text-ink" htmlFor="dispute-cat">
            {text("issue")}
          </label>
          <select id="dispute-cat" value={category} onChange={(e) => setCategory(e.target.value)} className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-[14px] text-ink outline-none focus:border-carbon">
            {CATEGORIES.map((v) => (
              <option key={v} value={v}>
                {text(v)}
              </option>
            ))}
          </select>
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={1000} placeholder={text("details")} aria-label={text("details")} className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-[14px] text-ink outline-none focus:border-carbon" />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={send} disabled={busy || reason.trim().length < 5} className="inline-flex h-10 items-center gap-2 rounded-full bg-ink px-5 text-[14px] font-medium text-white transition-colors hover:bg-khata-deep disabled:opacity-50">
              {busy && <Loader2 className="size-4 animate-spin" />} {text("send")}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="h-10 rounded-full px-4 text-[14px] text-ink-soft transition-colors hover:text-ink">
              {text("cancel")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** UPI AutoPay for an agreed instalment plan (test mode). */
export function AutoPayBox({ token, inv, onChange }: { token: string; inv: Invoice; onChange: () => void }) {
  const { text, date } = useBuyerText();
  const [busy, setBusy] = useState(false);
  if (!inv.plan?.length) return null;
  const active = inv.autopay?.status === "active";
  async function act(action: "create" | "revoke") {
    setBusy(true);
    try {
      await api(`/api/pay/${token}/mandate`, { body: { action } });
      onChange();
    } catch {
      toast.error(text("error"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="mt-6 rounded-2xl border border-border bg-surface p-4">
      <h2 className="text-sm font-medium text-ink">{text("autopayTitle")}</h2>
      <ol className="mt-2 space-y-1 text-sm figures">
        {inv.plan.map((p, i) => (
          <li key={p.date + i} className="flex justify-between gap-2">
            <span className="text-ink-soft">{i + 1}. {date(p.date)}</span>
            <span className="text-ink">{inr(p.amount)}</span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-xs leading-relaxed text-ink-soft">{text("autopayNote")}</p>
      {active ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-stamp">{text("autopayActive")}</p>
          <button type="button" disabled={busy} onClick={() => act("revoke")} className="text-sm text-ink-soft underline underline-offset-2 disabled:opacity-60">{text("autopayCancel")}</button>
        </div>
      ) : (
        <button type="button" disabled={busy} onClick={() => act("create")} className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-ink px-5 text-sm font-medium text-white disabled:opacity-60">
          {busy && <Loader2 className="size-4 animate-spin" />} {text("autopaySetup")}
        </button>
      )}
    </section>
  );
}
