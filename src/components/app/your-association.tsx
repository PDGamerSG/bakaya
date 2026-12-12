"use client";

import { ArrowUpRight, UsersRound } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/client";
import type { ClusterSettings } from "@/lib/cluster-data";

const path = "/api/settings/cluster";

export function YourAssociation() {
  const [cluster, setCluster] = useState<ClusterSettings>();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    api<ClusterSettings>(path, { signal: controller.signal }).then(setCluster).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, []);

  async function toggle(share: boolean) {
    setSaving(true);
    try {
      const updated = await api<ClusterSettings>(path, { body: { share } });
      setCluster(updated);
      toast.success(updated?.share ? "Sharing with your association" : "Your business is no longer shown in the cluster");
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setSaving(false);
    }
  }

  if (!cluster && !failed) return null;
  return (
    <section className="rounded-[20px] border border-border bg-surface p-5 md:p-6">
      <h2 className="flex items-center gap-2 text-[18px] font-medium tracking-[-0.025em] text-ink">
        <UsersRound className="size-5 text-khata" /> Your association
      </h2>
      {cluster ? (
        <>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[15px] text-ink">{cluster.name} · {cluster.district}</p>
            {cluster.url && (
              <a href={cluster.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[14px] font-medium text-khata hover:underline">
                Open cluster view <ArrowUpRight className="size-4" />
              </a>
            )}
          </div>
          <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl bg-paper-2 p-4 text-[13px] leading-relaxed text-ink-soft">
            <input type="checkbox" checked={cluster.share} disabled={saving} onChange={(e) => toggle(e.target.checked)}
              className="mt-1 size-4 shrink-0 accent-[var(--khata)]" />
            <span>
              <span className="block text-[14px] font-medium text-ink">Share my totals with this association</span>
              {cluster.consent_text}
            </span>
          </label>
        </>
      ) : <p className="mt-3 text-[14px] text-ink-soft">Association settings could not be loaded. Refresh the page to try again.</p>}
    </section>
  );
}
