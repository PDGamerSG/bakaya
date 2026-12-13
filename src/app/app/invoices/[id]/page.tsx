"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useShell } from "@/components/app/shell";
import { BuyerPanel } from "@/components/invoice/buyer-panel";
import { OptionsPanel } from "@/components/invoice/options-panel";
import { EinvoicePanel } from "@/components/invoice/einvoice";
import { ProofPanel } from "@/components/invoice/proof-panel";
import { RetentionPanel } from "@/components/invoice/retention-panel";
import { InvoiceHeader } from "@/components/invoice/header";
import { Ladder } from "@/components/invoice/ladder";
import { DemandLetter } from "@/components/invoice/letter";
import { Meters } from "@/components/invoice/meters";
import { Payments } from "@/components/invoice/payments";
import { DisputePanel, OfferPanel } from "@/components/invoice/resolve";
import { AuditLog, CostReceipts } from "@/components/invoice/records";
import { Thread } from "@/components/invoice/thread";
import type { InvoiceDetail } from "@/components/invoice/types";
import { useAction } from "@/components/invoice/use-action";
import { VoiceCall } from "@/components/invoice/voice-call";
import { api, fmtDate, STAGE_LABEL } from "@/lib/client";

export default function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { version } = useShell();
  const [d, setD] = useState<InvoiceDetail | null>(null);
  const [error, setError] = useState<{ status?: number; message: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api<InvoiceDetail>(`/api/invoices/${id}`);
      setD(r);
      setError(null);
    } catch (e) {
      const err = e as Error & { status?: number };
      setError({ status: err.status, message: err.message });
    }
  }, [id]);

  useEffect(() => {
    let live = true;
    api<InvoiceDetail>(`/api/invoices/${id}`)
      .then((r) => {
        if (!live) return;
        setD(r);
        setError(null);
      })
      .catch((e: Error & { status?: number }) => live && setError({ status: e.status, message: e.message }));
    return () => {
      live = false;
    };
  }, [id, version]);

  const { busy, run } = useAction(load);

  const tick = () =>
    run<{ ran: string[] }>(
      "tick",
      () => api(`/api/invoices/${id}/tick`, { body: {} }),
      (r) => (r.ran?.length ? `Ran: ${r.ran.map((s) => STAGE_LABEL[s] ?? s.replace(/_/g, " ")).join(", ")}` : "Nothing was due today"),
    );

  if (error) {
    return (
      <div className="py-24">
        <h1 className="text-[28px] leading-tight font-medium tracking-[-0.03em] text-ink md:text-[32px]">{error.status === 404 ? "This invoice is not in your ledger." : "The invoice did not load."}</h1>
        <p className="mt-2 text-[15px] text-ink-soft">{error.status === 404 ? "It may belong to the other demo business, or the demo was reset." : error.message}</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href="/app" className="inline-flex h-9 items-center rounded-full bg-ink px-4 text-[14px] font-medium text-white transition-colors hover:bg-khata-deep">
            Back to the ledger
          </Link>
          {error.status !== 404 && (
            <button type="button" onClick={() => load().catch(() => toast.error("Still failing"))} className="inline-flex h-9 items-center rounded-full border border-border bg-surface px-4 text-[14px] font-medium text-ink transition-colors hover:border-ink/25">
              Try again
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!d) return <Skeleton />;

  return (
    <div className="space-y-6">
      <InvoiceHeader d={d} />
      <Meters d={d} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          <Ladder d={d} busy={busy === "tick"} onTick={tick} />
          <Thread d={d} busy={busy} run={run} />
          <VoiceCall d={d} onChange={load} />
          <DemandLetter d={d} busy={busy} run={run} />
          <EinvoicePanel key={d.invoice.id} invoice={d.invoice} onSaved={load} />
          <ProofPanel invoiceId={d.invoice.id} />
        </div>
        <aside aria-label="Invoice actions" className="min-w-0 space-y-4 lg:sticky lg:top-24 lg:self-start">
          <Payments d={d} busy={busy} run={run} />
          <DisputePanel d={d} busy={busy} run={run} />
          <OfferPanel d={d} busy={busy} run={run} />
          <RetentionPanel d={d} onSaved={load} />
          <OptionsPanel invoiceId={d.invoice.id} version={d.invoice.payments?.length} />
          <BuyerPanel d={d} />
        </aside>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
        <CostReceipts d={d} />
        <AuditLog d={d} />
      </div>

      <p className="text-[12px] leading-relaxed text-ink-soft">
        Demo date {fmtDate(d.today)}. {d.interest.note}
      </p>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="animate-pulse space-y-6" aria-busy="true" aria-label="Loading invoice">
      <div className="h-4 w-20 rounded-full bg-paper-2" />
      <div className="h-10 w-2/3 rounded-xl bg-paper-2" />
      <div className="h-20 rounded-2xl bg-paper-2" />
      <div className="h-72 rounded-2xl bg-paper-2" />
    </div>
  );
}
