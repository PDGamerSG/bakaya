"use client";

import { useEffect, useState } from "react";
import { Check, PenLine, Printer } from "lucide-react";
import { Stamp } from "@/components/brand/stamp";
import { api, fmtDateTime } from "@/lib/client";
import { ActionButton, Section } from "./section";
import type { InvoiceDetail, Letter } from "./types";

type RunFn = <T>(key: string, fn: () => Promise<T>, success?: string | ((r: T) => string | null)) => Promise<T | undefined>;

/** Demand letter: prepared from ledger records, edited and approved by the owner. Nothing is final without approval. */
export function DemandLetter({ d, busy, run }: { d: InvoiceDetail; busy: string | null; run: RunFn }) {
  const inv = d.invoice;
  const letter = d.letter;
  // null while not editing; the letter body is shown as it is on the server.
  const [draft, setDraft] = useState<string | null>(null);
  const editing = draft !== null;
  const [elapsed, setElapsed] = useState(0);
  const drafting = busy === "letter";

  useEffect(() => {
    if (!drafting) return;
    const t0 = Date.now();
    const t = setInterval(() => setElapsed(Math.round((Date.now() - t0) / 1000)), 1000);
    return () => clearInterval(t);
  }, [drafting]);

  const overdue = inv.days_overdue > 0 && inv.status !== "paid";

  const create = () => {
    setElapsed(0);
    return run<{ letter: Letter }>(
      "letter",
      () => api(`/api/invoices/${inv.id}/letter`, { body: {} }),
      (r) => (r.letter.source === "template" ? "Template ready for review" : "Draft ready. Read it before you approve."),
    );
  };

  const save = async () => {
    if (!letter || draft === null) return;
    const r = await run("letter-save", () => api(`/api/invoices/${inv.id}/letter`, { method: "PATCH", body: { letter_id: letter.id, body: draft } }), "Changes saved");
    if (r) setDraft(null);
  };

  const approve = () => {
    if (!letter) return;
    if (!window.confirm("Approve this letter for the filing record? You must send it yourself and keep proof of delivery.")) return;
    run("letter-approve", () => api(`/api/invoices/${inv.id}/letter/approve`, { body: { letter_id: letter.id } }), "Letter approved");
  };

  const print = () => {
    if (!letter) return;
    const w = window.open("", "_blank", "width=820,height=1000");
    if (!w) return;
    const doc = w.document;
    doc.title = `Demand letter ${inv.number}`;
    const pre = doc.createElement("pre");
    pre.textContent = letter.body;
    pre.setAttribute(
      "style",
      "white-space:pre-wrap;font-family:Georgia,'Times New Roman',serif;font-size:13pt;line-height:1.6;max-width:42rem;margin:2.5rem auto;color:#111",
    );
    doc.body.appendChild(pre);
    w.focus();
    w.print();
  };

  return (
    <Section
      id="letter"
      title="Demand letter"
      note="Check the supply record, interest estimate and possible deferral of the buyer’s purchase deduction to the year of actual payment. Approval saves the letter. You send it separately."
      aside={
        letter && !editing ? (
          <>
            <ActionButton tone="ghost" onClick={print}>
              <Printer aria-hidden /> Print
            </ActionButton>
            {letter.status === "draft" && (
              <>
                <ActionButton tone="ghost" onClick={() => setDraft(letter.body)}>
                  <PenLine aria-hidden /> Edit
                </ActionButton>
                <ActionButton tone="stamp" busy={busy === "letter-approve"} onClick={approve}>
                  <Check aria-hidden /> Approve letter
                </ActionButton>
              </>
            )}
          </>
        ) : null
      }
    >
      {!letter && (
        <div className="rounded-xl bg-paper p-5">
          {drafting ? (
            <div aria-live="polite">
              <p className="text-[14px] font-medium text-ink">Preparing the letter from your records.</p>
              <p className="mt-1 text-[13px] text-ink-soft figures">{elapsed}s so far. The amounts come from your ledger, not from the model.</p>
              <div className="mt-4 h-1 overflow-hidden rounded-full bg-border">
                <div
                  className="h-full rounded-full bg-carbon transition-[width] duration-1000 ease-linear"
                  style={{ width: `${Math.min(95, (elapsed / 45) * 100)}%` }}
                />
              </div>
            </div>
          ) : overdue ? (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="max-w-[30rem] text-[14px] text-ink-soft">
                The invoice is {inv.days_overdue} days past due. Draft a letter now, or wait for the ladder to reach day +15.
              </p>
              <ActionButton tone="khata" onClick={create}>
                Draft the demand letter
              </ActionButton>
            </div>
          ) : (
            <p className="text-[14px] text-ink-soft">
              A demand letter can be drafted once the invoice is past its due date.
            </p>
          )}
        </div>
      )}

      {letter && (
        <div>
          <div className="mb-3 flex items-center gap-2">
            {letter.status === "approved" ? (
              <Stamp tone="paid" className="text-[12px]">
                Approved
              </Stamp>
            ) : (
              <Stamp tone="waiting" className="text-[12px]">
                Draft, not sent
              </Stamp>
            )}
          </div>
          {editing ? (
            <div>
              <label htmlFor="letter-body" className="sr-only">
                Letter text
              </label>
              <textarea
                id="letter-body"
                value={draft ?? ""}
                onChange={(e) => setDraft(e.target.value)}
                rows={22}
                className="w-full rounded-xl border border-border bg-surface px-4 py-4 text-[14px] leading-[1.7] text-ink outline-none transition-colors focus:border-carbon focus-visible:ring-3 focus-visible:ring-carbon/15 sm:px-6 sm:py-5"
              />
              <div className="mt-3 flex flex-wrap gap-2">
                <ActionButton busy={busy === "letter-save"} onClick={save} disabled={!draft?.trim() || draft === letter.body}>
                  Save changes
                </ActionButton>
                <ActionButton
                  tone="ghost"
                  onClick={() => setDraft(null)}
                >
                  Cancel
                </ActionButton>
              </div>
            </div>
          ) : (
            <article tabIndex={0} aria-label="Demand letter" className="max-h-[620px] overflow-y-auto rounded-xl border border-border bg-surface px-4 py-5 sm:px-8 sm:py-7">
              <pre className="font-sans text-[14px] leading-[1.75] break-words whitespace-pre-wrap text-ink">{letter.body}</pre>
            </article>
          )}
          <p className="mt-2 text-[12px] text-ink-soft">
            {letter.status === "approved" && letter.approved_at
              ? `Approved ${fmtDateTime(letter.approved_at)}. Confirm delivery separately.`
              : "Edit anything you want changed, then approve."}
          </p>
        </div>
      )}
    </Section>
  );
}
