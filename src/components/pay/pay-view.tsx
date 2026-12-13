"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, FileDown, Loader2, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Stamp } from "@/components/brand/stamp";
import { api, inr } from "@/lib/client";
import type { PayData } from "@/lib/pay-page";
import { TestNotice, useBuyerText } from "./buyer-frame";
import { AutoPayBox, DisputeBox, OfferBanners } from "./pay-extras";
import { AskBill } from "./ask-bill";

type PayInvoice = PayData["invoice"];
type PayRequest = { amount?: number; accept_offer?: boolean; take_discount?: boolean };
type PayResult = { reference?: string; amount?: number; full?: boolean };

export function PayView({ token, data }: { token: string; data: PayData }) {
  const { text } = useBuyerText();
  const router = useRouter();
  const [busy, startPayment] = useTransition();
  const inv = data.invoice;
  const settled = inv.status === "paid" || inv.balance <= 0;

  function pay(body: PayRequest) {
    startPayment(async () => {
      try {
        const result = await api<PayResult>(`/api/pay/${token}`, { body });
        if (result.amount && !result.full) {
          toast.success(text("partPaid", { amount: inr(result.amount) }), { description: result.reference });
        }
        // Re-read the recorded payment, including its business date, even on a duplicate submission.
        router.refresh();
        window.scrollTo(0, 0);
      } catch {
        toast.error(text("error"));
      }
    });
  }

  return (
    <>
      {settled ? <Receipt inv={inv} /> : <MoneyBlock inv={inv} />}
      <TestNotice />
      {!settled && <OfferBanners inv={inv} pay={pay} busy={busy} />}
      <BillCard inv={inv} />
      <a href={`/api/pay/${token}/invoice`} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-1.5 text-[14px] text-carbon underline underline-offset-4">
        <FileDown className="size-4" aria-hidden /> {text("copy")}
      </a>

      {!settled && (
        <>
          {inv.interest_so_far > 0 && <p className="mt-6 text-sm text-ink-soft">{text("principalOnly")}</p>}
          {data.upi_uri && <UpiBlock data={data} />}
          <PayNow key={inv.balance} inv={inv} gatewayUrl={data.gateway_url} busy={busy} pay={pay} />
          <AutoPayBox token={token} inv={inv} onChange={() => router.refresh()} />
          <DisputeBox token={token} dispute={inv.dispute} onChange={() => router.refresh()} />
        </>
      )}
      <AskBill token={token} />
      <OptIn token={token} inv={inv} />
    </>
  );
}

function MoneyBlock({ inv }: { inv: PayInvoice }) {
  const { text, date } = useBuyerText();
  return (
    <section className="panel rounded-2xl p-5 text-white md:p-6">
      <p className="text-sm text-white/80">{text("supplier")} · {inv.supplier}{inv.supplier_city && `, ${inv.supplier_city}`}</p>
      <p className="mt-1 text-sm">{inv.number} · {text("due")} {date(inv.due_date)}</p>
      <dl className="mt-5 space-y-2 text-sm figures">
        {([
          ["total", inv.total], ["received", inv.amount_paid], ["credits", inv.credited],
          ["principal", inv.balance], ["interest", inv.interest_so_far],
        ] as const).map(([key, amount]) => (
          <div key={key} className={`flex justify-between gap-3 ${key === "principal" ? "border-t border-white/20 pt-3 font-medium" : ""}`}>
            <dt>{text(key)}</dt>
            <dd className="shrink-0">{inr(amount, key === "interest" ? 2 : undefined)}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-1 text-xs leading-relaxed text-white/80">{text("asOf", { date: date(inv.as_of) })} · {text("rate")}</p>
      <h1 className="mt-4 border-t border-white/20 pt-4 text-sm">
        {text("totalDue")}
        <span className="mt-1 block text-[clamp(1.75rem,8vw,2.5rem)] leading-tight font-medium tracking-[-0.04em] figures">{inr(inv.total_due_now)}</span>
      </h1>
    </section>
  );
}

function Receipt({ inv }: { inv: PayInvoice }) {
  const { text, date } = useBuyerText();
  const receipt = inv.receipt;
  return (
    <section role="status" className="rounded-2xl border border-border bg-surface p-5 md:p-6">
      {receipt && <Stamp tone="paid" slam className="px-3 py-1 text-[15px]">{text("receipt")}</Stamp>}
      <dl className="mt-5 space-y-2 text-sm text-ink-soft">
        <div className="flex justify-between gap-3"><dt>{text("invoice")}</dt><dd className="text-ink">{inv.number}</dd></div>
        {receipt && (
          <>
            <div className="flex justify-between gap-3"><dt>{text("paid")}</dt><dd className="font-medium text-ink figures">{inr(receipt.amount)}</dd></div>
            <div className="flex justify-between gap-3"><dt>{text("date")}</dt><dd>{date(receipt.date)}</dd></div>
            <div className="flex justify-between gap-3"><dt>{text("reference")}</dt><dd className="font-mono break-all">{receipt.reference || "–"}</dd></div>
          </>
        )}
      </dl>
      <h1 className="mt-4 border-t border-border pt-4 font-medium text-stamp">{text("noDues")}</h1>
    </section>
  );
}

function BillCard({ inv }: { inv: PayInvoice }) {
  const { text, date } = useBuyerText();
  return (
    <section
      aria-label={text("invoice")}
      className="mt-4 rounded-2xl border border-border bg-surface p-5 md:p-6"
    >
      <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
        <div className="min-w-0">
          <p className="eyebrow">{text("invoice")}</p>
          <p className="mt-1.5 text-[15px] font-medium text-ink">{inv.supplier}</p>
          {inv.supplier_gstin && <p className="text-[12px] text-ink-soft">GSTIN {inv.supplier_gstin}</p>}
        </div>
        <div className="text-right">
          <p className="font-mono text-[12px] text-ink">{inv.number}</p>
          <p className="text-[12px] text-ink-soft">{date(inv.invoice_date)}</p>
        </div>
      </div>
      <p className="mt-4 text-[13px] text-ink-soft">
        {text("buyer")} · <span className="text-ink">{inv.buyer}</span>
      </p>
      <ul className="mt-2">
        {inv.items.map((it, i) => (
          <li key={i} className="flex items-baseline justify-between gap-4 border-b border-border py-3 text-[14px]">
            <span className="min-w-0 text-ink">
              {it.description}
              <span className="block text-[12px] text-ink-soft figures">
                {it.qty} {it.unit} × {inr(it.rate)}
              </span>
            </span>
            <span className="shrink-0 text-ink figures">{inr(it.amount)}</span>
          </li>
        ))}
      </ul>
      <dl className="mt-3 space-y-1.5 text-[13px] figures">
        <div className="flex justify-between text-ink-soft">
          <dt>{text("subtotal")}</dt>
          <dd>{inr(inv.subtotal)}</dd>
        </div>
        <div className="flex justify-between text-ink-soft">
          <dt>GST {inv.gst_rate}%</dt>
          <dd>{inr(inv.gst_amount)}</dd>
        </div>
        <div className="flex justify-between pt-1 text-[15px] font-medium text-ink">
          <dt>{text("total")}</dt>
          <dd>{inr(inv.total)}</dd>
        </div>
      </dl>
    </section>
  );
}

function UpiBlock({ data }: { data: PayData }) {
  const inv = data.invoice;
  const { text } = useBuyerText();
  return (
    <section aria-label={text("upi")} className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-5 rounded-2xl border border-border bg-surface p-5 md:p-6">
      {/* eslint-disable-next-line @next/next/no-img-element -- same-origin PNG from the API */}
      <img
        src={data.qr_url}
        alt={text("qr", { amount: inr(inv.balance), supplier: inv.supplier })}
        width={132}
        height={132}
        className="size-[112px] rounded-xl border border-border bg-white p-1.5 sm:size-[132px]"
      />
      <div className="min-w-0">
        <p className="text-[15px] font-medium text-ink">{text("scan")}</p>
        {inv.upi_id && <p className="mt-1 truncate font-mono text-[13px] text-ink-soft">{inv.upi_id}</p>}
        {data.upi_uri && (
          <a
            href={data.upi_uri}
            className="mt-3 inline-flex min-h-9 py-1 items-center gap-2 rounded-full border border-border bg-surface px-4 text-[14px] text-ink transition-colors hover:border-ink/25"
          >
            <Smartphone className="size-4" aria-hidden /> {text("upi")}
          </a>
        )}
      </div>
    </section>
  );
}

function PayNow({ inv, gatewayUrl, busy, pay }: {
  inv: PayInvoice;
  gatewayUrl: string | null;
  busy: boolean;
  pay: (body: PayRequest) => void;
}) {
  const { text } = useBuyerText();
  const { balance, minimum_payment: min } = inv;
  const [part, setPart] = useState(false);
  const [amount, setAmount] = useState("");
  const amountId = useId();
  const partValue = Number(amount);
  const partValid = !part || (Number.isFinite(partValue) && partValue >= min && partValue <= balance && /^\d+(\.\d{1,2})?$/.test(amount));
  const range = text("range", { min: inr(min), max: inr(balance) });

  return (
    <section aria-label={text("principal")} className="mt-6">
      <label className="flex cursor-pointer items-center gap-2.5 text-[14px] text-ink">
        <input
          type="checkbox"
          checked={part}
          onChange={(e) => setPart(e.target.checked)}
          className="size-4 accent-[var(--carbon)]"
        />
        {text("part")}
      </label>
      {part && (
        <div className="mt-3">
          <label htmlFor={amountId} className="text-[13px] text-ink-soft">
            {range}
          </label>
          <input
            id={amountId}
            type="number"
            inputMode="decimal"
            min={min}
            max={balance}
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            aria-invalid={!partValid}
            className="mt-1 h-12 w-full rounded-xl border border-border bg-surface px-3 text-[20px] font-medium tracking-[-0.02em] text-ink outline-none focus:border-carbon aria-invalid:border-danger figures"
          />
          {!partValid && amount && (
            <p className="mt-1 text-[13px] text-danger">
              {range}
            </p>
          )}
        </div>
      )}
      <button
        type="button"
        onClick={() => pay(part ? { amount: partValue } : {})}
        disabled={busy || !partValid}
        className="mt-5 inline-flex min-h-12 py-2 w-full items-center justify-center rounded-full bg-khata px-6 text-[16px] font-medium text-white figures transition-[background-color,transform] hover:bg-khata-deep active:scale-[0.98] disabled:opacity-50"
      >
        {busy && <Loader2 className="mr-2 size-4 animate-spin" />}
        {partValid ? text("pay", { amount: inr(part ? partValue : balance) }) : text("part")}
      </button>
      {gatewayUrl && (
        <a
          href={gatewayUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-border bg-surface text-[15px] text-ink transition-colors hover:border-ink/25"
        >
          {text("gateway")} <ExternalLink className="size-4" aria-hidden />
        </a>
      )}
    </section>
  );
}

function OptIn({ token, inv }: { token: string; inv: PayInvoice }) {
  const { text } = useBuyerText();
  const [on, setOn] = useState(inv.whatsapp_opted_in);
  const [busy, setBusy] = useState(false);

  const toggle = async (consent: boolean) => {
    setBusy(true);
    setOn(consent);
    try {
      await api(`/api/pay/${token}/opt-in`, { body: { consent } });
      toast.success(text("saved"));
    } catch {
      setOn(!consent);
      toast.error(text("error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mt-8 border-t border-border pt-6">
      <label className="flex cursor-pointer items-start gap-3 text-[14px] leading-[1.5] text-ink">
        <input
          type="checkbox"
          checked={on}
          disabled={busy}
          onChange={(e) => toggle(e.target.checked)}
          className="mt-1 size-4 shrink-0 accent-[var(--stamp)]"
        />
        <span>{text("whatsapp", { supplier: inv.supplier })}</span>
      </label>
    </section>
  );
}
