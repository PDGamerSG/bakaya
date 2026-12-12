"use client";

import { useState } from "react";
import { FileDown, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api, fmtDate, inr } from "@/lib/client";

export type PayOffer = { amount: number; pay_by: string; interest_waived: number } | null;
export type PayDispute = { status: string; category: string; raised_on: string; resolution: string | null } | null;

/** The supplier's settlement offer, accepted in one tap. */
export function OfferBanner({ token, offer, onPaid }: { token: string; offer: PayOffer; onPaid: (r: { ok: boolean; amount?: number; full?: boolean; reference?: string }) => void }) {
  const [busy, setBusy] = useState(false);
  if (!offer) return null;
  const accept = async () => {
    setBusy(true);
    try {
      onPaid(await api(`/api/pay/${token}`, { body: { accept_offer: true } }));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-4 rounded-2xl border border-stamp/25 bg-stamp/[0.05] p-5">
      <p className="text-[15px] font-medium text-ink">Offer from the supplier</p>
      <p className="mt-1 text-[14px] leading-[1.6] text-ink">
        Pay <span className="font-medium figures">{inr(offer.amount)}</span> by {fmtDate(offer.pay_by)} and {inr(offer.interest_waived)} of statutory interest is waived. After that date the full claim with interest stands.
      </p>
      <button type="button" onClick={accept} disabled={busy} className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-stamp text-[15px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60">
        {busy && <Loader2 className="size-4 animate-spin" />} Accept and pay {inr(offer.amount)} (test mode)
      </button>
    </div>
  );
}

const CATEGORIES: [string, string][] = [
  ["quality", "Quality of the goods"],
  ["short_supply", "Fewer goods than billed"],
  ["price_mismatch", "Wrong price or rate"],
  ["not_received", "Goods not received"],
  ["duplicate_invoice", "Billed twice"],
  ["other", "Something else"],
];

/** Raise an issue with the invoice: pauses reminders until the supplier responds. */
export function DisputeBox({ token, dispute, onChange }: { token: string; dispute: PayDispute; onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState("quality");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  if (dispute?.status === "open") {
    return (
      <p className="mt-6 rounded-xl border border-haldi/30 bg-haldi/[0.06] px-4 py-3 text-[14px] text-ink">
        You raised an issue on {fmtDate(dispute.raised_on)}. Reminders are paused until the supplier responds.
      </p>
    );
  }
  const send = async () => {
    setBusy(true);
    try {
      await api(`/api/pay/${token}/dispute`, { body: { category, reason } });
      toast.success("Sent to the supplier. Reminders are paused.");
      setOpen(false);
      onChange();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-6">
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="text-[14px] text-ink-soft underline underline-offset-4 hover:text-ink">
          Something wrong with this invoice?
        </button>
      ) : (
        <div className="space-y-3 rounded-2xl border border-border bg-surface p-5">
          <label className="block text-[15px] font-medium text-ink" htmlFor="dispute-cat">
            What is wrong?
          </label>
          <select id="dispute-cat" value={category} onChange={(e) => setCategory(e.target.value)} className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-[14px] text-ink outline-none focus:border-carbon">
            {CATEGORIES.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} placeholder="Tell the supplier what happened" aria-label="Details" className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-[14px] text-ink outline-none focus:border-carbon" />
          <div className="flex gap-2">
            <button type="button" onClick={send} disabled={busy || reason.trim().length < 5} className="inline-flex h-10 items-center gap-2 rounded-full bg-ink px-5 text-[14px] font-medium text-white transition-colors hover:bg-khata-deep disabled:opacity-50">
              {busy && <Loader2 className="size-4 animate-spin" />} Send to supplier
            </button>
            <button type="button" onClick={() => setOpen(false)} className="h-10 rounded-full px-4 text-[14px] text-ink-soft transition-colors hover:text-ink">
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function InvoiceCopy({ token }: { token: string }) {
  return (
    <a href={`/api/pay/${token}/invoice`} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-1.5 text-[14px] text-carbon underline underline-offset-4">
      <FileDown className="size-4" aria-hidden /> Invoice copy (print or save as PDF)
    </a>
  );
}

export type PayEarly = { pct: number; pay_by: string; amount_off: number; pay_amount: number } | null;

/** The supplier's early-payment discount, taken in one tap. */
export function EarlyBanner({ token, early, onPaid }: { token: string; early: PayEarly; onPaid: (r: { ok: boolean; amount?: number; full?: boolean; reference?: string }) => void }) {
  const [busy, setBusy] = useState(false);
  if (!early) return null;
  const take = async () => {
    setBusy(true);
    try {
      onPaid(await api(`/api/pay/${token}`, { body: { take_discount: true } }));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-4 rounded-2xl border border-carbon/25 bg-carbon/[0.05] p-5">
      <p className="text-[15px] font-medium text-ink">Pay early, pay less</p>
      <p className="mt-1 text-[14px] leading-[1.6] text-ink">
        Pay by {fmtDate(early.pay_by)} and take {early.pct}% off: <span className="font-medium figures">{inr(early.pay_amount)}</span> instead of {inr(early.pay_amount + early.amount_off)}.
      </p>
      <button type="button" onClick={take} disabled={busy} className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-carbon text-[15px] font-medium text-white transition-colors hover:bg-khata disabled:opacity-60">
        {busy && <Loader2 className="size-4 animate-spin" />} Pay {inr(early.pay_amount)} now (test mode)
      </button>
    </div>
  );
}
