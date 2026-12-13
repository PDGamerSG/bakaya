"use client";

import { useEffect, useState } from "react";
import { Copy, Link2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/client";

type Status = { active: boolean; url?: string; path?: string; created_at?: string | null };

/** Owner card: share a read-only link with the chartered accountant, or revoke it. */
export function AccountantLink() {
  const [s, setS] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<Status>("/api/settings/ca").then(setS).catch(() => {});
  }, []);
  async function act(action: "create" | "revoke") {
    setBusy(true);
    try {
      setS(await api<Status>("/api/settings/ca", { body: { action } }));
    } catch {
      toast.error("Could not change the link");
    } finally {
      setBusy(false);
    }
  }
  if (!s) return null;
  return (
    <section className="rounded-[20px] border border-border bg-surface p-5 md:p-6">
      <h2 className="flex items-center gap-2 text-[16px] font-semibold text-ink"><Link2 className="size-4" /> Your accountant</h2>
      <p className="mt-1 text-[13px] text-ink-soft">A read-only link with your debtors, interest accrued and received, the audit-log check and the Tally, GSTR-1 and ledger downloads. Your accountant can leave you notes.</p>
      {s.active ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <a href={s.path} target="_blank" rel="noreferrer" className="max-w-full truncate rounded-xl bg-paper px-3 py-2 font-mono text-[12px] text-ink">{s.url}</a>
          <button type="button" onClick={() => { navigator.clipboard?.writeText(s.url ?? ""); toast.success("Link copied"); }} className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-[13px] text-ink"><Copy className="size-3.5" /> Copy</button>
          <button type="button" disabled={busy} onClick={() => act("revoke")} className="rounded-xl px-3 py-2 text-[13px] text-danger disabled:opacity-60">Revoke</button>
        </div>
      ) : (
        <button type="button" disabled={busy} onClick={() => act("create")} className="mt-3 rounded-xl bg-ink px-4 py-2 text-[14px] text-white disabled:opacity-60">Create accountant link</button>
      )}
    </section>
  );
}
