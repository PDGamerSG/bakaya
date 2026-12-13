"use client";

import Link from "next/link";
import { useState } from "react";
import { Loader2, Lock } from "lucide-react";
import { toast } from "sonner";
import { api, fmtDate } from "@/lib/client";
import { RETENTION_CAVEAT, retentionLine } from "@/lib/retention-rules";
import { SUPPLY_KINDS, SUPPLY_LABEL, WORKS_NOTE, type SupplyKind } from "@/lib/supply-kind";
import type { InvoiceDetail } from "./types";

const fmt = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 2 });

/**
 * Retention money: the share a works buyer holds back until the defect
 * liability period ends. Moving it to a release invoice stops Bakaya chasing
 * money that is not yet due.
 */
export function RetentionPanel({ d, onSaved }: { d: InvoiceDetail; onSaved: () => void }) {
  const inv = d.invoice;
  const r = inv.retention;
  const [percent, setPercent] = useState("5");
  const [release, setRelease] = useState("");
  const [busy, setBusy] = useState(false);

  if (r) {
    const otherId = r.role === "held" ? r.release_invoice_id : r.parent_invoice_id;
    return (
      <div className="rounded-2xl border border-border bg-surface p-5">
        <h3 className="flex items-center gap-2 text-[15px] font-medium text-ink"><Lock className="size-4" /> Retention money</h3>
        <p className="mt-1 text-[13px] text-ink-soft">{retentionLine(r, fmt, fmtDate)}</p>
        <Link href={`/app/invoices/${otherId}`} className="mt-2 inline-block text-[13px] text-carbon underline underline-offset-2">
          Open {r.role === "held" ? r.release_number : r.parent_number}
        </Link>
        {r.role === "release" && <p className="mt-2 text-[12px] leading-relaxed text-ink-soft">{RETENTION_CAVEAT}</p>}
        <SupplyKindRow invoiceId={inv.id} value={inv.supply_kind} onSaved={onSaved} />
      </div>
    );
  }
  if (inv.status === "paid" || inv.doc_type === "retention") return null;

  const amount = Math.round(inv.total * Number(percent || 0)) / 100;
  async function save() {
    if (!release) return toast.error("Pick the release date from the contract");
    setBusy(true);
    try {
      const out = await api<{ release_number: string }>(`/api/invoices/${inv.id}/retention`, { body: { percent: Number(percent), release_on: release } });
      toast.success(`Moved to ${out.release_number}. Chased only after ${fmtDate(release)}.`);
      onSaved();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-border bg-surface p-5">
      <h3 className="flex items-center gap-2 text-[15px] font-medium text-ink"><Lock className="size-4" /> Retention and contract type</h3>
      <p className="mt-1 text-[13px] text-ink-soft">Government and contractor buyers often hold 5 to 10% until the defect liability period ends. Record it so Bakaya stops chasing that share early.</p>
      <div className="mt-3 flex flex-wrap items-end gap-2 text-[13px]">
        <label className="flex flex-col gap-1 text-ink-soft">Held %
          <input type="number" min={0.5} max={20} step={0.5} value={percent} onChange={(e) => setPercent(e.target.value)} className="w-20 rounded-lg border border-border bg-surface px-2 py-1.5 text-ink" />
        </label>
        <label className="flex flex-col gap-1 text-ink-soft">Release date
          <input type="date" value={release} min={inv.invoice_date} onChange={(e) => setRelease(e.target.value)} className="rounded-lg border border-border bg-surface px-2 py-1.5 text-ink" />
        </label>
        <button type="button" disabled={busy} onClick={save} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-1.5 text-ink hover:border-ink/40 disabled:opacity-60">
          {busy && <Loader2 className="size-3.5 animate-spin" />} Hold ₹{fmt(amount)}
        </button>
      </div>
      <SupplyKindRow invoiceId={inv.id} value={inv.supply_kind} onSaved={onSaved} />
    </div>
  );
}

/** Goods, services or works contract: a works contract is flagged before an ODR filing. */
function SupplyKindRow({ invoiceId, value, onSaved }: { invoiceId: string; value: string | null | undefined; onSaved: () => void }) {
  const [busy, setBusy] = useState(false);
  async function pick(kind: SupplyKind) {
    setBusy(true);
    try {
      await api(`/api/invoices/${invoiceId}/supply-kind`, { body: { kind } });
      onSaved();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-3 border-t border-border pt-3">
      <label className="flex flex-wrap items-center gap-2 text-[13px] text-ink-soft">This supply is
        <select disabled={busy} value={value ?? ""} onChange={(e) => pick(e.target.value as SupplyKind)} className="rounded-lg border border-border bg-surface px-2 py-1 text-ink">
          <option value="" disabled>choose</option>
          {SUPPLY_KINDS.map((k) => <option key={k} value={k}>{SUPPLY_LABEL[k]}</option>)}
        </select>
      </label>
      {value === "works_contract" && <p className="mt-2 text-[12px] leading-relaxed text-ink-soft">{WORKS_NOTE}</p>}
    </div>
  );
}
