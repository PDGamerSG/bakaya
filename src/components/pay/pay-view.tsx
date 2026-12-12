"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { ExternalLink, ShieldCheck, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Stamp } from "@/components/brand/stamp";
import { api, fmtDate, inr } from "@/lib/client";
import { DisputeBox, EarlyBanner, InvoiceCopy, OfferBanner, type PayDispute, type PayEarly, type PayOffer } from "./pay-extras";

type PayInvoice = {
  number: string;
  total: number;
  subtotal: number;
  gst_rate: number;
  gst_amount: number;
  items: { description: string; qty: number; unit: string; rate: number; amount?: number }[];
  invoice_date: string;
  due_date: string;
  status: string;
  paid_at: string | null;
  supplier: string;
  supplier_city: string | null;
  supplier_gstin: string | null;
  upi_id: string | null;
  buyer: string;
  amount_paid: number;
  balance: number;
  part_payments: number;
  offer?: PayOffer;
  dispute?: PayDispute;
  early_discount?: PayEarly;
};

type PayData = { invoice: PayInvoice; upi_uri: string | null; qr_url: string; gateway_url: string | null; mode: string };
type PayResult = { ok: boolean; reference?: string; amount?: number; full?: boolean; already_paid?: boolean };

export function PayView({ token }: { token: string }) {
  const [data, setData] = useState<PayData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PayResult | null>(null);

  const load = useCallback(() => {
    api<PayData>(`/api/pay/${token}`)
      .then(setData)
      .catch((e: Error & { status?: number }) =>
        setError(
          e.status === 404
            ? "This payment link is not valid. Ask the supplier to send it again."
            : `The invoice could not be loaded: ${e.message}`,
        ),
      );
  }, [token]);

  useEffect(load, [load]);

  if (error) {
    return (
      <Frame>
        <div className="py-20 text-center">
          <h1 className="font-display text-[28px] text-ink">Link not found</h1>
          <p className="mx-auto mt-3 max-w-[22rem] text-[15px] leading-[1.6] text-ink-soft">{error}</p>
        </div>
      </Frame>
    );
  }

  if (!data) {
    return (
      <Frame>
        <div className="space-y-4 py-10" aria-busy="true" aria-label="Loading invoice">
          <div className="h-6 w-1/2 animate-pulse rounded bg-paper-2" />
          <div className="h-14 w-2/3 animate-pulse rounded bg-paper-2" />
          <div className="h-48 animate-pulse rounded bg-paper-2" />
        </div>
      </Frame>
    );
  }

  const inv = data.invoice;
  const settled = inv.status === "paid" || inv.balance <= 0;

  return (
    <Frame>
      <p className="text-[14px] text-ink-soft">
        Invoice from <span className="text-ink">{inv.supplier}</span>
        {inv.supplier_city ? `, ${inv.supplier_city}` : ""}
      </p>

      {result && !result.already_paid ? (
        <PaidNow result={result} supplier={inv.supplier} onAgain={() => { setResult(null); load(); }} />
      ) : settled ? (
        <div className="mt-6 flex flex-col items-start gap-5">
          <Stamp tone="paid" slam className="px-4 py-2 text-[22px]">
            Paid
          </Stamp>
          <p className="text-[16px] leading-[1.6] text-ink">
            Invoice {inv.number} is paid{inv.paid_at ? ` as of ${fmtDate(inv.paid_at)}` : ""}. Nothing more is due.
          </p>
        </div>
      ) : (
        <div className="mt-3">
          <h1 className="font-display text-[46px] leading-none tracking-[-0.01em] text-ink figures sm:text-[54px]">
            {inr(inv.balance, inv.balance % 1 ? 2 : 0)}
          </h1>
          <p className="mt-3 text-[15px] text-ink-soft">
            {inv.amount_paid > 0 ? `Balance after ${inr(inv.amount_paid)} already paid. ` : ""}
            Due on <span className="text-ink">{fmtDate(inv.due_date)}</span>
          </p>
        </div>
      )}

      {!settled && !(result && !result.already_paid) && inv.dispute?.status !== "open" && (
        <OfferBanner token={token} offer={inv.offer ?? null} onPaid={setResult} />
      )}
      {!settled && !(result && !result.already_paid) && <EarlyBanner token={token} early={inv.early_discount ?? null} onPaid={setResult} />}

      <BillCard inv={inv} />
      <InvoiceCopy token={token} />

      {!settled && !(result && !result.already_paid) && (
        <>
          <UpiBlock data={data} />
          <PayNow token={token} balance={inv.balance} onPaid={setResult} gatewayUrl={data.gateway_url} />
        </>
      )}

      {!settled && !result && <DisputeBox token={token} dispute={inv.dispute ?? null} onChange={load} />}

      <OptIn token={token} supplier={inv.supplier} />

      <p className="mt-8 flex items-start gap-2 rounded-[4px] border border-haldi/40 bg-haldi/10 px-4 py-3 text-[13px] leading-[1.55] text-ink">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-[#a8730c]" aria-hidden />
        <span>
          Test mode: no money moves. The demo uses a test payment that goes through the same signed webhook a real
          payment would.
        </span>
      </p>
    </Frame>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col">
      <main className="mx-auto w-full max-w-[30rem] flex-1 px-5 pt-8 pb-16 sm:pt-14">{children}</main>
      <footer className="pb-8 text-center text-[12px] text-ink-soft/80">
        Payment page by <span className="font-display text-[14px] text-ink-soft">bakaya</span>, for the supplier named
        above.
      </footer>
    </div>
  );
}

function BillCard({ inv }: { inv: PayInvoice }) {
  return (
    <section
      aria-label="Invoice details"
      className="mt-8 rounded-[4px] bg-[#fbfcf7] px-5 pt-5 pb-4 shadow-[0_1px_0_rgb(28_35_64/0.06),0_24px_48px_-32px_rgb(28_35_64/0.4)]"
    >
      <div className="flex items-start justify-between gap-3 border-b border-ink/15 pb-3">
        <div>
          <p className="text-[14px] font-semibold text-ink">{inv.supplier}</p>
          {inv.supplier_gstin && <p className="text-[12px] text-ink-soft">GSTIN {inv.supplier_gstin}</p>}
        </div>
        <div className="text-right">
          <p className="font-mono text-[12px] text-ink">{inv.number}</p>
          <p className="text-[12px] text-ink-soft">{fmtDate(inv.invoice_date)}</p>
        </div>
      </div>
      <p className="mt-3 text-[12px] text-ink-soft">
        Billed to <span className="text-ink">{inv.buyer}</span>
      </p>
      <ul className="mt-2">
        {inv.items.map((it, i) => (
          <li key={i} className="flex items-baseline justify-between gap-4 border-b border-dashed border-ink/12 py-2 text-[14px]">
            <span className="min-w-0 text-ink">
              {it.description}
              <span className="block text-[12px] text-ink-soft figures">
                {it.qty} {it.unit} × {inr(it.rate)}
              </span>
            </span>
            <span className="shrink-0 text-ink figures">{inr(it.amount ?? it.qty * it.rate)}</span>
          </li>
        ))}
      </ul>
      <dl className="mt-2 space-y-1 text-[13px] figures">
        <div className="flex justify-between text-ink-soft">
          <dt>Subtotal</dt>
          <dd>{inr(inv.subtotal)}</dd>
        </div>
        <div className="flex justify-between text-ink-soft">
          <dt>GST {inv.gst_rate}%</dt>
          <dd>{inr(inv.gst_amount)}</dd>
        </div>
        <div className="flex justify-between pt-1 text-[15px] font-semibold text-ink">
          <dt>Total</dt>
          <dd>{inr(inv.total)}</dd>
        </div>
        {inv.amount_paid > 0 && (
          <div className="flex justify-between text-stamp">
            <dt>Paid so far</dt>
            <dd>− {inr(inv.amount_paid)}</dd>
          </div>
        )}
      </dl>
    </section>
  );
}

function UpiBlock({ data }: { data: PayData }) {
  const inv = data.invoice;
  return (
    <section aria-label="Pay by UPI" className="mt-8 grid grid-cols-[auto_1fr] items-center gap-5">
      {/* eslint-disable-next-line @next/next/no-img-element -- same-origin PNG from the API */}
      <img
        src={data.qr_url}
        alt={`UPI QR code to pay ${inr(inv.balance)} to ${inv.supplier}`}
        width={132}
        height={132}
        className="size-[132px] rounded-[4px] border border-ink/10 bg-white p-1.5"
      />
      <div className="min-w-0">
        <p className="text-[15px] font-medium text-ink">Scan with any UPI app</p>
        {inv.upi_id && <p className="mt-1 truncate font-mono text-[13px] text-ink-soft">{inv.upi_id}</p>}
        {data.upi_uri && (
          <a
            href={data.upi_uri}
            className="mt-3 inline-flex h-9 items-center gap-2 rounded-md border border-ink/20 px-3 text-[14px] text-ink transition-colors hover:border-ink/45"
          >
            <Smartphone className="size-4" aria-hidden /> Open in UPI app
          </a>
        )}
      </div>
    </section>
  );
}

function PayNow({
  token,
  balance,
  gatewayUrl,
  onPaid,
}: {
  token: string;
  balance: number;
  gatewayUrl: string | null;
  onPaid: (r: PayResult) => void;
}) {
  const [part, setPart] = useState(false);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const amountId = useId();

  const min = Math.min(100, balance);
  const partValue = Number(amount);
  const partValid = !part || (Number.isFinite(partValue) && partValue >= min && partValue <= balance);
  const payAmount = part && amount ? Math.min(partValue || 0, balance) : balance;

  const pay = async () => {
    if (!partValid) return;
    setBusy(true);
    try {
      const r = await api<PayResult>(`/api/pay/${token}`, { body: part ? { amount: partValue } : {} });
      onPaid(r);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Pay now" className="mt-8 border-t border-ink/10 pt-6">
      <label className="flex cursor-pointer items-center gap-2.5 text-[14px] text-ink">
        <input
          type="checkbox"
          checked={part}
          onChange={(e) => setPart(e.target.checked)}
          className="size-4 accent-[var(--carbon)]"
        />
        Pay part of it now
      </label>
      {part && (
        <div className="mt-3">
          <label htmlFor={amountId} className="text-[13px] text-ink-soft">
            Amount (₹{min.toLocaleString("en-IN")} to {inr(balance)})
          </label>
          <input
            id={amountId}
            type="number"
            inputMode="decimal"
            min={min}
            max={balance}
            step="1"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder={String(Math.round(balance / 2))}
            aria-invalid={!partValid}
            className="hand mt-1 w-full border-b border-ink/25 bg-transparent pb-1 text-[26px] text-carbon outline-none focus:border-carbon aria-invalid:border-khata figures"
          />
          {!partValid && amount && (
            <p className="mt-1 text-[13px] text-khata">
              Enter between ₹{min.toLocaleString("en-IN")} and {inr(balance)}.
            </p>
          )}
        </div>
      )}
      <button
        type="button"
        onClick={pay}
        disabled={busy || !partValid || (part && !amount)}
        className="mt-5 inline-flex h-12 w-full items-center justify-center rounded-md bg-khata px-6 text-[16px] font-medium text-[#fbf6f2] shadow-[inset_0_-2px_0_rgb(0_0_0/0.18)] transition-[background-color,transform] hover:bg-khata-deep active:scale-[0.98] disabled:opacity-50"
      >
        {busy ? "Paying…" : `Pay ${inr(payAmount, payAmount % 1 ? 2 : 0)} now (test mode)`}
      </button>
      {gatewayUrl && (
        <a
          href={gatewayUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-md border border-ink/20 text-[15px] text-ink transition-colors hover:border-ink/45"
        >
          Pay with Razorpay (test) <ExternalLink className="size-4" aria-hidden />
        </a>
      )}
    </section>
  );
}

function PaidNow({ result, supplier, onAgain }: { result: PayResult; supplier: string; onAgain: () => void }) {
  return (
    <div className="mt-6 flex flex-col items-start gap-5" role="status">
      <Stamp tone="paid" slam className="px-4 py-2 text-[22px]">
        {result.full ? "Paid" : "Part paid"}
      </Stamp>
      <div>
        <p className="font-display text-[34px] leading-none text-ink figures">{inr(result.amount ?? 0, (result.amount ?? 0) % 1 ? 2 : 0)}</p>
        <p className="mt-3 text-[15px] leading-[1.6] text-ink-soft">
          {result.full
            ? `Received. ${supplier} has been told, and the reminders have stopped.`
            : `Received as a part payment. ${supplier} has been told.`}
        </p>
        {result.reference && (
          <p className="mt-2 text-[13px] text-ink-soft">
            Reference <span className="font-mono text-ink">{result.reference}</span>
          </p>
        )}
      </div>
      {!result.full && (
        <button type="button" onClick={onAgain} className="text-[14px] text-carbon underline underline-offset-4">
          See the remaining balance
        </button>
      )}
    </div>
  );
}

function OptIn({ token, supplier }: { token: string; supplier: string }) {
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);

  const toggle = async (consent: boolean) => {
    setBusy(true);
    setOn(consent);
    try {
      await api(`/api/pay/${token}/opt-in`, { body: { consent } });
      toast.success(consent ? `Reminders from ${supplier} will come on WhatsApp.` : "WhatsApp reminders are off.");
    } catch (e) {
      setOn(!consent);
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="WhatsApp reminders" className="mt-8 border-t border-ink/10 pt-6">
      <label className="flex cursor-pointer items-start gap-3 text-[15px] leading-[1.5] text-ink">
        <input
          type="checkbox"
          checked={on}
          disabled={busy}
          onChange={(e) => toggle(e.target.checked)}
          className="mt-1 size-4 shrink-0 accent-[var(--stamp)]"
        />
        <span>
          Send me payment reminders from {supplier} on WhatsApp
          <span className="mt-1 block text-[13px] text-ink-soft">Reply STOP to any message to turn them off.</span>
        </span>
      </label>
    </section>
  );
}
