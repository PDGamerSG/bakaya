"use client";

import { FileText, Scale } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { api, inr } from "@/lib/client";

export function Grade({ grade }: { grade?: string | null }) {
  const tone =
    grade === "A" ? "text-stamp bg-stamp/10" : grade === "B" ? "text-carbon bg-carbon/10" : grade === "C" ? "text-haldi bg-haldi/10" : "text-danger bg-danger/10";
  return (
    <span
      className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl text-[16px] font-semibold", grade ? tone : "bg-paper-2 text-ink-soft")}
      aria-label={grade ? `Payment grade ${grade}` : "Not graded yet"}
    >
      {grade ?? "–"}
    </span>
  );
}

const button = "inline-flex min-h-7 items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[12px] text-ink transition-colors hover:border-ink/25 disabled:opacity-60";

export function BuyerActions({ id, name, overdue, children }: {
  id: string; name: string; overdue: boolean; children?: React.ReactNode;
}) {
  const [busy, setBusy] = useState<"statement" | "portal" | null>(null);
  const path = `/api/buyers/${id}`;

  async function share(kind: "statement" | "portal") {
    setBusy(kind);
    try {
      const statement = kind === "statement";
      const result = await api<{ confirm_url: string; balance: number; token: string }>(
        `${path}/${kind}`, statement ? { body: {} } : undefined,
      );
      const url = statement ? new URL(result.confirm_url, location.origin).pathname : `/portal/${result.token}`;
      const link = location.origin + url;
      const copied = await navigator.clipboard?.writeText(link).then(() => true, () => false);
      toast.success(statement ? `Statement for ${name} created` : `Buyer portal for ${name}`, {
        description: (statement ? `Balance ${inr(result.balance, 2)}. ` : "") + (copied ? "Link copied." : "Open the page to copy its link."),
        action: { label: "Open", onClick: () => window.open(link, "_blank", "noopener") },
      });
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mt-2.5 flex flex-wrap gap-1.5">
      <button type="button" className={button} disabled={!!busy} onClick={() => share("statement")}>
        {busy === "statement" ? "Creating…" : "Create statement of account"}
      </button>
      <a href={`${path}/msme1`} target="_blank" rel="noopener" className={button}>
        <FileText className="size-3" /> MSME-1 statement
      </a>
      {overdue && (
        <Link href={`/app/buyers/${id}/odr`} className={button}>
          <Scale className="size-3" /> ODR application
        </Link>
      )}
      <button type="button" className={button} disabled={!!busy} onClick={() => share("portal")}>
        {busy === "portal" ? "Opening…" : "Copy buyer portal link"}
      </button>
      {children}
    </div>
  );
}
