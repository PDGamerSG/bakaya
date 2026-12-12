"use client";

import Link from "next/link";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "cn";
import type { SalePreview } from "@/lib/try-sale";
import { TRY_SAMPLES } from "@/lib/try-samples";

type Item = { description: string; qty: number; unit: string; rate: number };
type Result = {
  extractor: "claude" | "evon" | "sarvam" | "rules";
  extracted: { buyer_name: string; items: Item[]; gst_rate: number | null; agreed_credit_days: number | null; clarifying_question: string | null };
  preview: SalePreview | null;
};

const READ_BY: Record<Result["extractor"], string> = {
  claude: "Read by Claude, checked by code",
  evon: "Read by Gnani Evon, checked by code",
  sarvam: "Read by Sarvam, checked by code",
  rules: "Read by built-in rules (no AI model answered)",
};

const rupees = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const day = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/**
 * "Try it": a visitor picks or types one sale sentence and sees the invoice
 * fields, the legal due date, the interest and the buyer's reminder. Read-only;
 * nothing is saved (POST /api/try).
 */
export function TryIt() {
  const [text, setText] = useState(TRY_SAMPLES[0].text);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [lang, setLang] = useState<string>("hi-IN");

  const run = async (t = text) => {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/try", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ transcript: t }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? "Could not read that");
      setResult(d);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read that");
    } finally {
      setBusy(false);
    }
  };

  const pick = (t: string) => {
    setText(t);
    run(t);
  };

  const p = result?.preview;
  const reminder = p?.reminders.find((r) => r.lang === lang) ?? p?.reminders[0];

  return (
    <section id="try" aria-labelledby="try-h" className="border-t border-border py-16 md:py-20">
      <div className="mx-auto grid max-w-[1240px] gap-10 px-5 md:px-8 lg:grid-cols-[0.9fr_1.1fr]">
        <div>
          <h2 id="try-h" className="text-[30px] font-medium tracking-[-0.035em] leading-[1.1] text-ink md:text-[38px]">
            Say a sale. See what the buyer gets.
          </h2>
          <p className="mt-4 max-w-[30rem] text-[16px] leading-[1.6] text-ink-soft">
            Pick a sentence or type your own, the way an owner would say it. Bakaya reads it, works out the legal due
            date and the interest in code, and writes the reminder in the buyer&apos;s language. Nothing is saved.
          </p>

          <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Sample sentences">
            <span className="self-center text-[13px] text-ink-soft">Try:</span>
            {TRY_SAMPLES.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => pick(s.text)}
                disabled={busy}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-[13px] transition-colors disabled:opacity-60",
                  text === s.text ? "border-ink bg-ink text-white" : "border-border bg-surface text-ink hover:border-ink/25",
                )}
              >
                {s.label}
              </button>
            ))}
          </div>

          <label htmlFor="try-text" className="sr-only">
            Sale sentence
          </label>
          <textarea
            id="try-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={400}
            rows={3}
            className="mt-4 w-full resize-none rounded-2xl border border-border bg-surface px-4 py-3 text-[16px] leading-[1.5] text-ink outline-none focus:border-ink/40"
          />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => run()}
              disabled={busy || text.trim().length < 3}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-[15px] font-medium text-white transition-[background-color,transform] hover:bg-khata-deep active:scale-[0.97] disabled:opacity-60"
            >
              {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
              Read it
            </button>
            <span className="text-[12px] text-ink-soft">Odia, Hindi, Bengali or English digits all work.</span>
          </div>
          {error && <p className="mt-3 text-[14px] text-danger">{error}</p>}
        </div>

        <div aria-live="polite" className="min-h-[320px] rounded-[20px] border border-border bg-surface p-5 sm:p-6">
          {!result && (
            <div className="flex h-full min-h-[280px] items-center justify-center text-center text-[14px] text-ink-soft">
              Press &ldquo;Read it&rdquo; or pick a sample to see the invoice, the due date and the reminder.
            </div>
          )}

          {result && !p && (
            <div className="text-[15px] text-ink">
              <p className="font-medium">Bakaya would ask the owner:</p>
              <p className="mt-2 text-ink-soft">{result.extracted.clarifying_question ?? "What was sold, how many, and at what rate?"}</p>
              <p className="mt-4 text-[13px] text-ink-soft">It never guesses a price or a quantity.</p>
            </div>
          )}

          {result && p && (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[15px] font-semibold text-ink">{result.extracted.buyer_name || "Buyer not named"}</p>
                <span className="rounded-full bg-ink/[0.06] px-2.5 py-1 text-[11px] text-ink-soft">
                  {READ_BY[result.extractor] ?? READ_BY.rules}
                </span>
              </div>

              <table className="mt-3 w-full text-[14px]">
                <tbody className="divide-y divide-ink/10">
                  {result.extracted.items.map((i, k) => (
                    <tr key={k}>
                      <td className="py-1.5 pr-3 text-ink">{i.description}</td>
                      <td className="py-1.5 pr-3 text-right text-ink-soft figures">
                        {i.qty} {i.unit === "pcs" ? "" : i.unit} × {rupees(i.rate)}
                      </td>
                      <td className="py-1.5 text-right text-ink figures">{rupees(i.qty * i.rate)}</td>
                    </tr>
                  ))}
                  <tr>
                    <td className="py-1.5 text-ink-soft" colSpan={2}>
                      GST {p.gst_rate}%
                    </td>
                    <td className="py-1.5 text-right text-ink-soft figures">{rupees(p.gst_amount)}</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 font-medium text-ink" colSpan={2}>
                      Total
                    </td>
                    <td className="py-1.5 text-right font-medium text-ink figures">{rupees(p.total)}</td>
                  </tr>
                </tbody>
              </table>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl bg-paper p-3">
                  <p className="text-[12px] text-ink-soft">Due under s.15</p>
                  <p className="mt-1 text-[18px] font-semibold text-ink figures">{day(p.due_date)}</p>
                  <p className="mt-1 text-[12px] leading-[1.5] text-ink-soft">
                    {p.capped ? "The agreed credit is longer than the law allows, so it is capped at 45 days." : p.due_rule}
                  </p>
                </div>
                <div className="rounded-xl bg-paper p-3">
                  <p className="text-[12px] text-ink-soft">Interest the buyer owes if late (s.16)</p>
                  <ul className="mt-1 space-y-0.5 text-[13px] figures">
                    {p.interest.map((i) => (
                      <li key={i.days_late} className="flex justify-between gap-2">
                        <span className="text-ink-soft">{i.days_late} days late</span>
                        <span className="text-danger">{rupees(i.interest)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-4">
                <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Reminder language">
                  <span className="mr-1 text-[12px] text-ink-soft">Overdue reminder in</span>
                  {p.reminders.map((r) => (
                    <button
                      key={r.lang}
                      type="button"
                      role="tab"
                      aria-selected={reminder?.lang === r.lang}
                      onClick={() => setLang(r.lang)}
                      className={cn(
                        "rounded px-2 py-0.5 text-[12px] transition-colors",
                        reminder?.lang === r.lang ? "bg-ink text-paper" : "text-ink-soft hover:text-ink",
                      )}
                    >
                      {r.name}
                    </button>
                  ))}
                </div>
                <p lang={reminder?.lang.slice(0, 2) === "od" ? "or" : reminder?.lang.slice(0, 2)} className="mt-2 rounded-2xl rounded-tl-md bg-stamp/10 p-3 text-[14px] leading-[1.55] text-ink">
                  {reminder?.text}
                </p>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[12px] text-ink-soft">
                <span>Sample supplier and invoice number. Interest at 3× the RBI bank rate, compounded monthly.</span>
                <Link href="/login" className="font-medium text-carbon hover:underline">
                  Make it a real invoice in the demo →
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
