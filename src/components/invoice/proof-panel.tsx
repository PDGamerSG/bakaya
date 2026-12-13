"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FileCheck2, Loader2, Paperclip } from "lucide-react";
import { toast } from "sonner";
import { api, fmtDate } from "@/lib/client";
import { ATTACHMENT_KINDS, KIND_LABEL, type AttachmentKind } from "@/lib/attachment-rules";

type Att = { id: string; kind: AttachmentKind; filename: string; mime: string; size: number; sha256: string; created_at: string };

/** Proof of delivery or acceptance: what turns "owner to attach" into evidence in the ODR filing. */
export function ProofPanel({ invoiceId }: { invoiceId: string }) {
  const [list, setList] = useState<Att[]>([]);
  const [kind, setKind] = useState<AttachmentKind>("delivery_challan");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const load = useCallback(() => {
    api<{ attachments: Att[] }>(`/api/invoices/${invoiceId}/attachments`).then((d) => setList(d.attachments)).catch(() => {});
  }, [invoiceId]);
  useEffect(load, [load]);

  async function upload(file: File) {
    const form = new FormData();
    form.append("file", file);
    form.append("kind", kind);
    setBusy(true);
    try {
      await api(`/api/invoices/${invoiceId}/attachments`, { form });
      toast.success("Attached. Its fingerprint is in the audit log.");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="rounded-2xl border border-border bg-surface p-5 md:p-6">
      <h3 className="flex items-center gap-2 text-[15px] font-medium text-ink"><FileCheck2 className="size-4" /> Proof of delivery</h3>
      <p className="mt-1 text-[13px] text-ink-soft">The s.15 clock runs from acceptance. Attach the signed challan, e-way bill or transporter receipt; it goes into the ODR filing bundle.</p>
      {list.length > 0 && (
        <ul className="mt-3 space-y-1.5 text-[13px]">
          {list.map((a) => (
            <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-2">
              <a href={`/api/invoices/${invoiceId}/attachments/${a.id}`} className="text-carbon underline underline-offset-2">{KIND_LABEL[a.kind] ?? a.kind}</a>
              <span className="text-[12px] text-ink-soft">{a.filename} · {Math.round(a.size / 1024)} KB · {fmtDate(String(a.created_at).slice(0, 10))} · <span className="font-mono">{a.sha256.slice(0, 10)}…</span></span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <select value={kind} onChange={(e) => setKind(e.target.value as AttachmentKind)} aria-label="Document type" className="rounded-lg border border-border bg-surface px-2 py-1.5 text-[13px] text-ink">
          {ATTACHMENT_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
        </select>
        <input ref={input} type="file" accept="image/jpeg,image/png,application/pdf" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-1.5 text-[13px] text-ink hover:border-ink/40 disabled:opacity-60">
          {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Paperclip className="size-3.5" />} Attach a photo or PDF
        </button>
        <span className="text-[12px] text-ink-soft">JPEG, PNG or PDF, up to 1 MB</span>
      </div>
    </div>
  );
}
