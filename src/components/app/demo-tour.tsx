"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Loader2, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { api, inr } from "@/lib/client";

/**
 * Guided tour for judges and first-time visitors: seven steps that run the
 * whole story on this visitor's private sandbox, from a spoken sale to the ODR
 * filing and the buyer paying. Every step calls the same API the product uses.
 */

const SALE = "Sent 40 Bomkai silk sarees to Puri Saree Emporium at 6200 each, 30 days credit";

type State = { step: number; invoiceId?: string; buyerId?: string; payToken?: string; portal?: string; hidden?: boolean };
type Draft = { draft: { buyer_id: string | null; new_buyer: unknown; items: unknown[]; gst_rate: number; acceptance_date: string; agreed_due_date: string | null } };
type Detail = { invoice: { id: string; buyer_id: string; pay_token: string; number: string; total: number; due_date: string; status: string; balance: number }; interest: { interest: number }; today: string };

const STEPS = [
  { title: "Speak a sale", body: `Bakaya turns the owner's words into a GST invoice with the legal due date. We use: “${SALE}”.`, cta: "Create the invoice" },
  { title: "Let 35 days pass", body: "The demo clock jumps. The reminder ladder runs: reminders before and on the due date, then a firm one citing s.15–16 with the interest so far.", cta: "Jump 35 days" },
  { title: "The buyer promises a date", body: "A WhatsApp reply from the buyer: “Will pay in five days”. The agent records a promise and pauses reminders.", cta: "Send the buyer's reply" },
  { title: "The promise is broken", body: "Ten more days. The broken promise lowers the buyer's grade, the ladder resumes, and the AI call and demand letter come due.", cta: "Jump 10 days" },
  { title: "Draft the demand letter", body: "Written in the owner's name, citing s.15, s.16, s.23 and the buyer's lost s.43B(h) deduction. Amounts come from code; the owner approves it.", cta: "Draft it" },
  { title: "Prepare the ODR filing", body: "The MSME ODR application, items a–h of the scheme guidelines, filled from the ledger, with the interest worked out.", cta: "Open the application" },
  { title: "The buyer pays", body: "The buyer's portal shows every open invoice with interest so far. One tap pays them (test mode).", cta: "Open the buyer portal" },
];

function human(stages: string[]) {
  return stages
    .map((x) => (x.startsWith("deadline:") ? `a nudge before the buyer's ${x.split(":")[1] === "day45" ? "day-45 tax deadline" : "deadline"}` : x.replaceAll("_", " ")))
    .join(", ");
}

function key(biz: string) {
  return `bakaya-tour:${biz}`;
}

export function DemoTour({ businessId, onChange, onClock }: { businessId: string; onChange: () => void; onClock: (today: string) => void }) {
  // Rendered only after the dashboard data loads in the browser, so localStorage is available.
  const [s, setS] = useState<State>(() => {
    const raw = typeof window !== "undefined" ? window.localStorage.getItem(key(businessId)) : null;
    return raw ? (JSON.parse(raw) as State) : { step: 0 };
  });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const save = (next: State) => {
    setS(next);
    window.localStorage.setItem(key(businessId), JSON.stringify(next));
  };

  if (s.hidden) {
    return (
      <button type="button" onClick={() => save({ ...s, hidden: false })} className="inline-flex items-center gap-1.5 text-[13px] text-carbon underline underline-offset-4">
        <Sparkles className="size-3.5" /> Show the guided demo
      </button>
    );
  }

  const run = async () => {
    setBusy(true);
    try {
      const n = s.step;
      if (n === 0) {
        const x = await api<Draft>("/api/intake/extract", { body: { transcript: SALE } });
        const created = await api<Detail>("/api/invoices", { body: { ...x.draft, source: "voice", transcript: SALE, language: "en-IN" } });
        setNote(`Invoice ${created.invoice.number} for ${inr(created.invoice.total)}, due ${created.invoice.due_date} by s.15.`);
        save({ step: 1, invoiceId: created.invoice.id, buyerId: created.invoice.buyer_id, payToken: created.invoice.pay_token });
      } else if (n === 1) {
        const r = await api<{ ran: Record<string, string[]>; today: string }>("/api/clock", { body: { advance_days: 35 } });
        onClock(r.today);
        const mine = s.invoiceId ? r.ran[s.invoiceId] ?? [] : [];
        setNote(`Demo date ${r.today}. Due on this invoice: ${mine.length ? human(mine) : "nothing"}. Only the latest reminder went out, and each buyer got one message, not a burst.`);
        save({ ...s, step: 2 });
      } else if (n === 2) {
        const d = await api<Detail>(`/api/invoices/${s.invoiceId}`);
        const promise = new Date(`${d.today}T00:00:00Z`);
        promise.setUTCDate(promise.getUTCDate() + 5);
        const date = promise.toISOString().slice(0, 10);
        const r = await api<{ intent: string }>(`/api/invoices/${s.invoiceId}/reply`, { body: { text: `Will pay on ${date}` } });
        setNote(`Read as “${r.intent.replaceAll("_", " ")}”. Reminders pause until ${date}.`);
        save({ ...s, step: 3 });
      } else if (n === 3) {
        const r = await api<{ ran: Record<string, string[]>; today: string }>("/api/clock", { body: { advance_days: 10 } });
        onClock(r.today);
        const mine = s.invoiceId ? r.ran[s.invoiceId] ?? [] : [];
        setNote(`Demo date ${r.today}. ${mine.includes("promise_broken") ? "Promise broken: the buyer's grade drops and the ladder resumes. " : ""}Now due: ${human(mine.filter((x) => x !== "promise_broken"))}.`);
        save({ ...s, step: 4 });
      } else if (n === 4) {
        toast.info("Drafting with Claude Opus can take up to a minute (instant from the template without a key).");
        await api(`/api/invoices/${s.invoiceId}/letter`, { body: {} });
        setNote("Draft ready. Open the invoice to read, edit, approve or print it.");
        save({ ...s, step: 5 });
      } else if (n === 5) {
        window.open(`/app/buyers/${s.buyerId}/odr`, "_blank");
        save({ ...s, step: 6 });
      } else if (n === 6) {
        const p = await api<{ token: string }>(`/api/buyers/${s.buyerId}/portal`);
        window.open(`/portal/${p.token}`, "_blank");
        save({ ...s, step: 7, portal: p.token });
      }
      onChange();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const done = s.step >= STEPS.length;
  const cur = STEPS[Math.min(s.step, STEPS.length - 1)];

  return (
    <section aria-labelledby="tour-h" className="panel relative overflow-hidden rounded-[20px] p-5 text-white md:p-7">
      <button type="button" onClick={() => save({ ...s, hidden: true })} aria-label="Hide the guided demo" className="absolute top-4 right-4 rounded-full p-1.5 text-white/60 hover:bg-white/10 hover:text-white">
        <X className="size-4" />
      </button>
      <h2 id="tour-h" className="flex items-center gap-2 text-[20px] font-medium tracking-[-0.03em]">
        <Sparkles className="size-4 text-marigold" /> Guided demo
      </h2>
      <ol className="mt-4 flex flex-wrap gap-1.5" aria-label="Steps">
        {STEPS.map((st, i) => (
          <li key={st.title} className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px]", i < s.step ? "bg-white/15 text-white" : i === s.step ? "bg-white text-ink" : "bg-white/[0.06] text-white/60")}>
            {i < s.step ? <Check className="size-3" /> : <span className="figures">{i + 1}</span>} {st.title}
          </li>
        ))}
      </ol>
      {done ? (
        <div className="mt-5">
          <p className="text-[16px]">That is the whole story: a spoken sale became an invoice, the law set the clock, the agent chased politely, then firmly, and the case was ready to file.</p>
          <p className="mt-4 text-[14px] text-white/70">More to try:</p>
          <ul className="mt-2 grid gap-2 text-[14px] sm:grid-cols-2 lg:grid-cols-3">
            {[
              s.invoiceId && { href: `/app/invoices/${s.invoiceId}#call`, label: "Call the buyer and get paid on the call" },
              s.invoiceId && { href: `/app/invoices/${s.invoiceId}`, label: "Record a dispute, then issue a credit note" },
              s.buyerId && { href: `/app/buyers/${s.buyerId}/odr`, label: "Start the case clock after filing" },
              { href: "#ask-h", label: "Ask Bakaya in Odia: who owes me most?" },
              { href: "#neg-h", label: "Set what the agent may offer, then reply “need more time”" },
              { href: "/lab", label: "Watch the guard lab block 11 attacks" },
            ]
              .filter(Boolean)
              .map((x) => (
                <li key={(x as { href: string }).href}>
                  <Link href={(x as { href: string }).href} className="block rounded-xl bg-white/[0.08] px-3 py-2.5 hover:bg-white/[0.14]">
                    {(x as { label: string }).label}
                  </Link>
                </li>
              ))}
          </ul>
          <div className="mt-4 flex flex-wrap gap-3 text-[14px]">
            {s.invoiceId && (
              <Link href={`/app/invoices/${s.invoiceId}`} className="underline underline-offset-4">
                Open the invoice
              </Link>
            )}
            <a href="/api/evals" target="_blank" rel="noreferrer" className="underline underline-offset-4">
              Check the legal maths
            </a>
            <button type="button" onClick={() => save({ step: 0 })} className="underline underline-offset-4">
              Start again
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-5 grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
          <div>
            <p className="text-[13px] text-white/60">
              Step {s.step + 1} of {STEPS.length}
            </p>
            <p className="mt-1 text-[18px] font-medium">{cur.title}</p>
            <p className="mt-1 max-w-[40rem] text-[14px] leading-[1.6] text-white/80">{cur.body}</p>
            {note && <p className="mt-3 rounded-xl bg-white/10 px-3 py-2 text-[13px] text-white">{note}</p>}
            {s.invoiceId && s.step > 0 && (
              <Link href={`/app/invoices/${s.invoiceId}`} className="mt-2 inline-block text-[13px] text-white/80 underline underline-offset-4">
                Watch it on the invoice
              </Link>
            )}
          </div>
          <button type="button" onClick={run} disabled={busy} className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-white px-5 text-[15px] font-medium text-ink transition-transform active:scale-[0.97] disabled:opacity-60">
            {busy && <Loader2 className="size-4 animate-spin" />} {cur.cta}
          </button>
        </div>
      )}
    </section>
  );
}
