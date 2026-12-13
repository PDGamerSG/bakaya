"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Copy, Printer, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";

/** Copies a value to the clipboard so the owner can paste it into the ODR portal. */
export function CopyButton({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setDone(true);
      setTimeout(() => setDone(false), 1400);
    } catch {
      toast.error("Copy failed. Select the text and copy it by hand.");
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={`Copy ${label}`}
      className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-paper-2 hover:text-ink print:hidden"
    >
      {done ? <Check className="size-3.5 text-stamp" /> : <Copy className="size-3.5" />}
    </button>
  );
}

export function PrintButton({ label = "Print or save as PDF" }: { label?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex h-9 items-center gap-2 rounded-full bg-ink px-4 text-[14px] font-medium text-white transition-[background-color,transform] hover:bg-khata-deep active:scale-[0.97] print:hidden"
    >
      <Printer className="size-4" aria-hidden /> {label}
    </button>
  );
}

/** A titled section of a printable document. */
export function DocSection({
  title,
  marker,
  children,
  className,
}: {
  title: string;
  marker?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("break-inside-avoid-page border-t border-border pt-6 pb-8 print:border-black/20 print:pt-4 print:pb-5", className)}>
      <h2 className="flex items-baseline gap-3 text-[18px] leading-tight font-medium tracking-[-0.025em] text-ink print:text-[15px]">
        {marker && <span className="font-mono text-[12px] tracking-[0.04em] text-ink-soft print:text-[10px]">{marker}</span>}
        {title}
      </h2>
      <div className="mt-4 print:mt-2">{children}</div>
    </section>
  );
}

/** Label/value pairs. With `copy`, each value gets a copy button. */
export function Fields({
  rows,
  copy = false,
}: {
  rows: { label: string; value: string | number | null | undefined }[];
  copy?: boolean;
}) {
  return (
    <dl className="divide-y divide-border border-y border-border print:divide-black/15 print:border-black/15">
      {rows.map((r) => {
        const v = r.value === null || r.value === undefined || r.value === "" ? null : String(r.value);
        return (
          <div
            key={r.label}
            className={cn(
              "grid items-start gap-3 py-2.5 print:py-1.5",
              copy ? "grid-cols-[minmax(96px,200px)_minmax(0,1fr)_auto]" : "grid-cols-[minmax(84px,112px)_minmax(0,1fr)]",
            )}
          >
            <dt className="pt-0.5 text-[13px] text-ink-soft print:text-[10px]">{r.label}</dt>
            <dd className={cn("text-[14px] leading-[1.5] break-words print:text-[11px]", v ? "text-ink" : "text-ink-soft")}>
              {v ?? "Not given"}
            </dd>
            {copy && (v ? <CopyButton value={v} label={r.label} /> : <span className="w-7" />)}
          </div>
        );
      })}
    </dl>
  );
}

export function CheckRow({ ok, label, detail }: { ok: boolean; label: string; detail?: string }) {
  return (
    <li className="flex items-start gap-3 py-2">
      <span
        className={cn(
          "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full",
          ok ? "bg-stamp/10 text-stamp" : "bg-danger/10 text-danger",
        )}
        role="img"
        aria-label={ok ? "Done" : "Not done"}
      >
        {ok ? <Check className="size-3" /> : <X className="size-3" />}
      </span>
      <span className="text-[14px] leading-[1.5] text-ink print:text-[11px]">
        {label}
        {detail && <span className="block text-[13px] text-ink-soft print:text-[10px]">{detail}</span>}
      </span>
    </li>
  );
}

/** Centered loading / error states for document pages. */
export function DocState({ error, back }: { error?: string | null; back?: { href: string; label: string } }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-5 px-6 text-center text-[15px] text-ink-soft">
      <h1 className="sr-only">{error ? "Document unavailable" : "Preparing the document"}</h1>
      <p>{error ?? "Preparing the document…"}</p>
      {error && back && (
        <Link href={back.href} className="inline-flex h-9 items-center rounded-full bg-ink px-4 text-[14px] font-medium text-white transition-colors hover:bg-khata-deep">
          {back.label}
        </Link>
      )}
    </div>
  );
}

/** Working notes belong to this printout only. Never infer an attestation from them. */
export function OwnerReview({ fields }: { fields: string[] }) {
  return (
    <DocSection title="Owner review before filing">
      <p className="mb-3 text-[13px] text-ink-soft print:hidden">Notes appear on this printout only. Leaving or refreshing clears them.</p>
      <div className="space-y-3">
        {fields.map((field) => (
          <div key={field} className="break-inside-avoid">
            <p className="text-[14px] text-ink print:text-[11px]">{field}</p>
            <div
              role="textbox"
              aria-label={field}
              aria-multiline="true"
              contentEditable="plaintext-only"
              className="mt-1 min-h-8 rounded border border-border bg-paper-2 px-2 py-1 text-[14px] whitespace-pre-wrap text-ink focus:outline-khata print:border-black/30 print:bg-white print:text-[11px]"
            />
          </div>
        ))}
      </div>
    </DocSection>
  );
}
