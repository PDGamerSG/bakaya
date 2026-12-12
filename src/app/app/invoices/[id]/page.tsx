"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useShell } from "@/components/app/shell";
import { BuyerPanel } from "@/components/invoice/buyer-panel";
import { EinvoicePanel } from "@/components/invoice/einvoice";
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
        <h1 className="font-display text-[32px] text-ink">{error.status === 404 ? "This invoice is not in your ledger." : "The invoice did not load."}</h1>
        <p className="mt-3 text-[15px] text-ink-soft">{error.status === 404 ? "It may belong to the other demo business, or the demo was reset." : error.message}</p>
        <div className="mt-6 flex gap-3">
          <Link href="/app" className="text-[15px] font-medium text-khata underline-offset-4 hover:underline">
            Back to the ledger
          </Link>
          {error.status !== 404 && (
            <button type="button" onClick={() => load().catch(() => toast.error("Still failing"))} className="text-[15px] text-ink-soft hover:text-ink">
              Try again
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!d) return <Skeleton />;

  return (
    <div className="space-y-10">
      <InvoiceHeader d={d} />
      <Meters d={d} />

      <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-14">
        <div className="min-w-0 space-y-12">
          <Ladder d={d} busy={busy === "tick"} onTick={tick} />
          <Thread d={d} busy={busy} run={run} />
          <VoiceCall d={d} onChange={load} />
          <DemandLetter d={d} busy={busy} run={run} />
          <EinvoicePanel key={d.invoice.id} invoice={d.invoice} onSaved={load} />
        </div>
        <aside className="space-y-10 lg:sticky lg:top-24 lg:self-start lg:border-l lg:border-ink/12 lg:pl-8">
          <Payments d={d} busy={busy} run={run} />
          <DisputePanel d={d} busy={busy} run={run} />
          <OfferPanel d={d} busy={busy} run={run} />
          <BuyerPanel d={d} />
        </aside>
      </div>

      <div className="grid gap-12 lg:grid-cols-2">
        <CostReceipts d={d} />
        <AuditLog d={d} />
      </div>

      <p className="text-[12px] text-ink-soft">
        Demo date {fmtDate(d.today)}. {d.interest.note}
      </p>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="animate-pulse space-y-8" aria-busy="true" aria-label="Loading invoice">
      <div className="h-4 w-20 rounded bg-paper-2" />
      <div className="h-12 w-2/3 rounded bg-paper-2" />
      <div className="h-16 rounded bg-paper-2" />
      <div className="h-72 rounded bg-paper-2" />
    </div>
  );
}
