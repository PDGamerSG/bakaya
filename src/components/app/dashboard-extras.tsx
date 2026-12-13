"use client";

import { recordingWav } from "@/lib/recording";

import { useEffect, useRef, useState } from "react";
import { FileUp, Landmark, Loader2, Mic, Send, Square } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, fmtDate, inr } from "@/lib/client";
import { deductionNote, RATE_NOTE } from "@/lib/legal-wording";
import { addDays } from "@/lib/legal";
import type { StatementPreview } from "@/lib/reconcile";

/* ---------------------------------------------------------------- Ask Bakaya */

type AskResult = {
  question: string;
  heard: { transcript: string } | null;
  answer: string;
  language: string;
  source: "claude" | "template";
  tool_calls: { name: string; input: unknown }[];
  audio: { audioBase64: string; mime: string } | null;
};

const TOOL_LABEL: Record<string, string> = {
  business_summary: "your totals",
  list_invoices: "invoices",
  buyer_profile: "a buyer's record",
  cash_forecast: "the cash forecast",
  next_actions: "what waits for you",
  receivables_ageing: "how late the money is",
};

const EXAMPLES = ["Who owes me the most?", "କେତେ ଟଙ୍କା ବାକି ଅଛି?", "इस हफ्ते क्या करना है?", "How much is more than 45 days late?"];

function pickMime() {
  if (typeof MediaRecorder === "undefined") return undefined;
  for (const m of ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"]) if (MediaRecorder.isTypeSupported(m)) return m;
  return undefined;
}

/** Ask a question by voice or text, in any of the four languages; the answer is read from the owner's own records. */
export function AskBakaya() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [result, setResult] = useState<AskResult | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => () => audioRef.current?.pause(), []);

  const show = async (r: AskResult) => {
    setResult(r);
    if (r.audio) {
      audioRef.current?.pause();
      const a = new Audio(`data:${r.audio.mime};base64,${r.audio.audioBase64}`);
      audioRef.current = a;
      await a.play().catch(() => {});
    }
  };

  const ask = async (q: string) => {
    if (q.trim().length < 2) return;
    setBusy(true);
    try {
      await show(await api<AskResult>("/api/ask", { body: { question: q.trim(), speak: true } }));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const toggleMic = async () => {
    if (recording) {
      recRef.current?.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = pickMime();
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
        const form = new FormData();
        form.append("speak", "true");
        setBusy(true);
        try {
          form.append("audio", await recordingWav(blob), "question.wav");
          await show(await api<AskResult>("/api/ask", { form }));
        } catch (e) {
          toast.error((e as Error).message);
        } finally {
          setBusy(false);
        }
      };
      recRef.current = rec;
      rec.start();
      setRecording(true);
      setTimeout(() => rec.state === "recording" && rec.stop(), 15_000);
    } catch {
      toast.error("The microphone is not available. Type the question instead.");
    }
  };

  return (
    <section aria-labelledby="ask-h" className="rounded-[20px] border border-border bg-surface p-5 md:p-6">
      <h2 id="ask-h" className="text-[18px] font-medium tracking-[-0.025em] text-ink">
        Ask Bakaya
      </h2>
      <p className="mt-1 text-[14px] text-ink-soft">Speak or type in Odia, Hindi, Bengali or English. Answers come from your own ledger, read aloud.</p>
      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(text);
        }}
      >
        <button
          type="button"
          onClick={toggleMic}
          disabled={busy}
          aria-label={recording ? "Stop recording" : "Ask by voice"}
          className={cn(
            "inline-flex size-10 shrink-0 items-center justify-center rounded-full transition-[background-color,transform] active:scale-[0.95] disabled:opacity-60",
            recording ? "animate-pulse bg-danger text-white" : "bg-ink text-white hover:bg-khata-deep",
          )}
        >
          {recording ? <Square className="size-4" /> : <Mic className="size-4" />}
        </button>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={recording ? "Listening… tap the square to stop" : "Who owes me the most?"}
          aria-label="Your question"
          className="h-10 min-w-0 flex-1 rounded-xl border border-border bg-surface px-3 text-[15px] text-ink outline-none focus:border-carbon"
        />
        <button
          type="submit"
          disabled={busy || text.trim().length < 2}
          className="inline-flex h-10 items-center gap-1.5 rounded-full bg-ink px-4 text-[14px] font-medium text-white hover:bg-khata-deep disabled:opacity-50"
        >
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
          Ask
        </button>
      </form>
      {!result && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {EXAMPLES.map((q) => (
            <button key={q} type="button" onClick={() => { setText(q); void ask(q); }} className="rounded-full border border-border bg-paper px-2.5 py-1 text-[12px] text-ink-soft hover:border-ink/25 hover:text-ink">
              {q}
            </button>
          ))}
        </div>
      )}
      {result && (
        <div className="mt-4 border-t border-border pt-4">
          {result.heard && <p className="text-[13px] text-ink-soft">You asked: “{result.heard.transcript}”</p>}
          <p className="mt-1 text-[16px] leading-[1.6] text-ink">{result.answer}</p>
          <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[12px] text-ink-soft">
            {result.tool_calls.length > 0 ? (
              <>
                <span>Looked at</span>
                {[...new Set(result.tool_calls.map((t) => t.name))].map((n) => (
                  <span key={n} className="rounded-full bg-carbon/10 px-2 py-0.5 text-carbon">
                    {TOOL_LABEL[n] ?? n}
                  </span>
                ))}
              </>
            ) : (
              <span>{result.source === "template" ? "No ledger lookup needed" : "Answered from your ledger"}</span>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

/* ---------------------------------------------------------------- Ageing */

export type Ageing = {
  buckets: { id: string; label: string; amount: number; share: number }[];
  beyond_45_days: number;
  dso_days: number | null;
  avg_days_to_pay: number | null;
  on_time_share: number | null;
};

const BUCKET_COLOR: Record<string, string> = {
  not_due: "bg-stamp",
  d1_15: "bg-marigold",
  d16_45: "bg-[#e2742a]",
  d46_90: "bg-danger",
  d90_plus: "bg-[#7f1d1d]",
};

/** How old the unpaid money is, as one stacked bar, with the usual collection measures. */
export function AgeingBar({ a, today }: { a: Ageing; today: string }) {
  const total = a.buckets.reduce((s, b) => s + b.amount, 0);
  if (!total) return null;
  return (
    <section aria-labelledby="ageing-h" className="rounded-[20px] border border-border bg-surface p-5 md:p-6">
      <h2 id="ageing-h" className="text-[18px] font-medium tracking-[-0.025em] text-ink">
        How late the money is
      </h2>
      <div className="mt-2 space-y-2 text-[14px] leading-relaxed text-ink-soft">
        <p><strong className="font-medium text-ink">Payment deadline.</strong> Ageing counts days past the MSMED s.15 due date. Written terms allow up to 45 days from acceptance or deemed acceptance. Without written terms, payment is due within 15 days.</p>
        <p><strong className="font-medium text-ink">Income tax.</strong> {deductionNote(today)} Check the buyer’s books, turnover and tax regime. Presumptive taxation may leave no separate deduction to defer.</p>
        <p><strong className="font-medium text-ink">MSME-1.</strong> Specified companies should check half-yearly reporting for micro and small supplier dues beyond 45 days from acceptance or deemed acceptance. This uses a different clock from the chart.</p>
        <p>{RATE_NOTE}</p>
      </div>
      <div className="mt-5 flex h-3 w-full gap-[2px] overflow-hidden rounded-full bg-paper-2" role="img" aria-label="Unpaid money by days late">
        {a.buckets.filter((b) => b.amount > 0).map((b) => (
          <div key={b.id} className={cn("h-full", BUCKET_COLOR[b.id])} style={{ width: `${(b.amount / total) * 100}%` }} title={`${b.label}: ${inr(b.amount)}`} />
        ))}
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1.5 text-[13px] md:grid-cols-5">
        {a.buckets.map((b) => (
          <li key={b.id} className="flex items-center gap-2">
            <span className={cn("size-2.5 shrink-0 rounded-full", BUCKET_COLOR[b.id])} aria-hidden />
            <span className="text-ink-soft">{b.label}</span>
            <span className="ml-auto text-ink figures md:ml-0">{inr(b.amount)}</span>
          </li>
        ))}
      </ul>
      <dl className="mt-5 grid grid-cols-2 gap-4 text-[13px] md:grid-cols-4">
        <Fact label="Beyond 45 days" value={inr(a.beyond_45_days)} />
        <Fact label="Days sales outstanding" value={a.dso_days === null ? "–" : `${a.dso_days} days`} />
        <Fact label="Average days to pay" value={a.avg_days_to_pay === null ? "–" : `${a.avg_days_to_pay} days`} />
        <Fact label="Paid on time" value={a.on_time_share === null ? "–" : `${Math.round(a.on_time_share * 100)}%`} />
      </dl>
    </section>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-ink-soft">{label}</dt>
      <dd className="mt-1 text-[20px] font-medium tracking-[-0.03em] text-ink figures">{value}</dd>
    </div>
  );
}

/* ---------------------------------------------------------------- Import */

type Preview = {
  summary: { invoices: number; duplicates: number; fully_paid_skipped: number; new_buyers: number; outstanding: number; overdue: number; interest_accrued: number };
  rows: { line: number; number: string | null; buyer: string; buyer_status: string; duplicate: boolean; due_date: string; balance: number; days_overdue: number; interest: number }[];
  errors: { line: number; errors: string[] }[];
};

/** Bring an existing ledger in from a CSV or Tally export: preview first, then import. */
export function ImportLedger({ onDone }: { onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [csv, setCsv] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);

  const readFile = async (f: File | undefined) => {
    if (!f) return;
    setCsv(await f.text());
    setPreview(null);
  };

  const run = async (dry: boolean) => {
    setBusy(true);
    try {
      if (dry) setPreview(await api<Preview>("/api/invoices/import", { body: { csv, dry_run: true } }));
      else {
        const r = await api<{ imported: number }>("/api/invoices/import", { body: { csv, dry_run: false } });
        toast.success(`Imported ${r.imported} invoices. Each buyer gets one up-to-date reminder.`);
        setOpen(false);
        setCsv("");
        setPreview(null);
        onDone();
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 text-[13px] text-ink transition-colors hover:border-ink/25"
      >
        <FileUp className="size-3.5" /> Import ledger
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-[720px]">
          <DialogHeader>
            <DialogTitle>Import unpaid invoices</DialogTitle>
            <DialogDescription>
              From Excel or a Tally export, saved as CSV. Nothing is created until you check the preview.{" "}
              <a href="/api/invoices/import" download className="text-carbon underline underline-offset-4">
                Download the template
              </a>
              .
            </DialogDescription>
          </DialogHeader>
          <input type="file" accept=".csv,text/csv" onChange={(e) => readFile(e.target.files?.[0])} className="text-[13px]" aria-label="CSV file" />
          <textarea
            value={csv}
            onChange={(e) => {
              setCsv(e.target.value);
              setPreview(null);
            }}
            rows={5}
            placeholder="…or paste the CSV here"
            className="w-full rounded-xl border border-border bg-paper p-2.5 font-mono text-[12px] text-ink outline-none focus:border-carbon"
          />
          {preview && (
            <div className="space-y-3 text-[13px]">
              <p className="text-ink">
                {preview.summary.invoices} to import ({preview.summary.new_buyers} new buyers), {inr(preview.summary.outstanding)} owed, {inr(preview.summary.interest_accrued)} interest built up.
                {preview.summary.duplicates ? ` ${preview.summary.duplicates} already on file.` : ""}
                {preview.summary.fully_paid_skipped ? ` ${preview.summary.fully_paid_skipped} fully paid, skipped.` : ""}
              </p>
              {preview.errors.length > 0 && (
                <ul className="rounded-xl bg-danger/[0.07] px-3 py-2 text-danger">
                  {preview.errors.map((e) => (
                    <li key={e.line}>
                      Line {e.line}: {e.errors.join("; ")}
                    </li>
                  ))}
                </ul>
              )}
              <div tabIndex={0} className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left">
                  <thead className="text-ink-soft">
                    <tr>
                      <th className="py-1 pr-3 font-normal">Invoice</th>
                      <th className="py-1 pr-3 font-normal">Buyer</th>
                      <th className="py-1 pr-3 font-normal">Due (s.15)</th>
                      <th className="py-1 pr-3 text-right font-normal">Balance</th>
                      <th className="py-1 text-right font-normal">Interest</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((r) => (
                      <tr key={r.line} className={cn("border-t border-border", r.duplicate && "opacity-50")}>
                        <td className="py-1 pr-3 font-mono text-[12px]">{r.number ?? "new"}</td>
                        <td className="py-1 pr-3">
                          {r.buyer} {r.buyer_status === "new" && <span className="text-ink-soft">(new)</span>}
                        </td>
                        <td className="py-1 pr-3">
                          {fmtDate(r.due_date)}
                          {r.days_overdue > 0 && <span className="text-danger"> · {r.days_overdue}d late</span>}
                        </td>
                        <td className="py-1 pr-3 text-right figures">{inr(r.balance)}</td>
                        <td className="py-1 text-right figures text-danger">{inr(r.interest, 2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => run(true)} disabled={busy || csv.length < 10} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 text-[13px] text-ink disabled:opacity-50">
              {busy && !preview ? <Loader2 className="size-3.5 animate-spin" /> : null} Preview
            </button>
            <button
              type="button"
              onClick={() => run(false)}
              disabled={busy || !preview || preview.errors.length > 0 || preview.summary.invoices === 0}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-ink px-4 text-[13px] font-medium text-white hover:bg-khata-deep disabled:opacity-50"
            >
              {busy && preview ? <Loader2 className="size-3.5 animate-spin" /> : null} Import {preview?.summary.invoices ?? ""} invoices
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

/* ---------------------------------------------------------------- Bank reconciliation */

type ApplyResult = { applied: number; skipped: { invoice_id: string; reason: string }[] };

export function MatchBankStatement({ today, onDone }: { today: string; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [csv, setCsv] = useState("");
  const [preview, setPreview] = useState<StatementPreview | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [result, setResult] = useState<ApplyResult | null>(null);

  const close = () => {
    setOpen(false);
    setCsv("");
    setPreview(null);
    setSelected([]);
    setResult(null);
  };

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const sample = async () => {
    const response = await fetch("/samples/bank-statement-sample.csv");
    if (!response.ok) throw new Error("Could not load the sample statement.");
    // The demo invoices move with the clock. Shift only the sample's four dates.
    const text = await response.text();
    setCsv(text.replace(/\b(09|10|11|12)\/12\/26\b/g, (_, day) => addDays(today, Number(day) - 12)));
  };

  const check = async () => {
    const data = await api<StatementPreview>("/api/reconcile/preview", { body: { csv } });
    setPreview(data);
    setSelected(data.proposals.flatMap((p, i) => p?.confidence === "high" ? [i] : []).slice(0, 200));
  };

  const matches = selected.flatMap((i) => {
    const proposal = preview?.proposals[i];
    if (!preview || !proposal) return [];
    const { date, reference } = preview.credits[i];
    const tds = (proposal as { tds?: { amount: number; kind: string } }).tds;
    return [{ invoice_id: proposal.invoice_id, amount: proposal.amount, date, reference, ...(tds ? { tds: { amount: tds.amount, kind: tds.kind } } : {}) }];
  });

  const apply = async () => {
    const data = await api<ApplyResult>("/api/reconcile/apply", { body: { matches } });
    onDone();
    if (data.skipped.length) setResult(data);
    else {
      toast.success(`Recorded ${data.applied} bank payment${data.applied === 1 ? "" : "s"}.`);
      close();
    }
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 text-[13px] text-ink transition-colors hover:border-ink/25">
        <Landmark className="size-3.5" /> Match bank statement
      </button>
      <Dialog open={open} onOpenChange={(next) => { if (!busy && !next) close(); }}>
        <DialogContent className="max-h-[90svh] min-w-0 grid-cols-1 overflow-y-auto sm:max-w-[820px]">
          <DialogHeader>
            <DialogTitle>Match bank statement</DialogTitle>
            <DialogDescription>
              {result ? `${result.applied} recorded, ${result.skipped.length} skipped.` :
                "Review credits against open invoices. Only the payments you select and apply will change your ledger."}
            </DialogDescription>
          </DialogHeader>
          {result ? (
            <ul className="space-y-1 rounded-xl bg-paper p-3 text-[13px]">
              {result.skipped.map((s, i) => (
                <li key={i}>{preview?.proposals.find((p) => p?.invoice_id === s.invoice_id)?.number} · {s.reason}</li>
              ))}
            </ul>
          ) : !preview ? (
            <>
              <input
                type="file"
                accept=".csv,text/csv"
                aria-label="Bank statement CSV"
                disabled={busy}
                className="w-full text-[13px]"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void run(async () => setCsv(await file.text()));
                }}
              />
              <textarea
                rows={6}
                aria-label="Statement CSV"
                placeholder="…or paste the bank statement CSV here"
                value={csv}
                disabled={busy}
                onChange={(e) => setCsv(e.target.value)}
                className="w-full rounded-xl border border-border bg-paper p-2.5 font-mono text-[12px] text-ink outline-none focus:border-carbon"
              />
              <p className="text-[13px] text-ink-soft">
                <button type="button" disabled={busy} onClick={() => run(sample)} className="text-carbon underline underline-offset-4">Use the sample statement</button>
                {" "}for Utkal Handloom Weavers, dated to match the demo clock.
              </p>
              {csv.length > 2_000_000 && <p className="text-danger">Split the statement into files of up to 2,000,000 characters each.</p>}
            </>
          ) : (
            <div className="space-y-3 text-[13px]">
              <p className="text-ink-soft">
                {preview.credits.length ? `${preview.credits.length} credits. Only high-confidence matches are preselected. Apply up to 200 at a time.` : "No new credits found."}
              </p>
              {preview.skipped.length > 0 && (
                <details className="rounded-xl bg-paper px-3 py-2" open={!preview.credits.length}>
                  <summary className="cursor-pointer text-danger">Skipped rows ({preview.skipped.length})</summary>
                  {preview.skipped.map((s) => <p key={s.line}>Line {s.line} · {s.reason}</p>)}
                </details>
              )}
              {preview.credits.length > 0 && (
                <div tabIndex={0} className="max-h-[45svh] overflow-auto">
                  <table className="w-full min-w-[640px] table-fixed text-left">
                    <thead className="sticky top-0 bg-paper-2 text-ink-soft">
                      <tr>
                        <th className="w-9 py-2"><span className="sr-only">Select</span></th>
                        <th className="font-normal">Bank credit</th>
                        <th className="font-normal">Invoice</th>
                        <th className="font-normal">Why it matches</th>
                        <th className="w-28 pr-2 text-right font-normal">Proposed</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.credits.map((credit, i) => {
                        const p = preview.proposals[i];
                        const checked = selected.includes(i);
                        return (
                          <tr key={credit.line} className="border-t border-border align-top text-ink">
                            <td className="p-2">
                              {p && <input
                                type="checkbox"
                                aria-label={`Apply credit on line ${credit.line} to ${p.number}`}
                                className="accent-khata"
                                disabled={busy || (!checked && selected.length >= 200)}
                                checked={checked}
                                onChange={() => setSelected(checked ? selected.filter((n) => n !== i) : [...selected, i])}
                              />}
                            </td>
                            <td className="break-words py-2 pr-3">
                              <span className="figures">{inr(credit.amount, 2)}</span> · {fmtDate(credit.date)}
                              <div>{credit.narration}</div>
                              <div className="text-[12px] text-ink-soft">{credit.reference}</div>
                            </td>
                            {p ? (
                              <>
                                <td className="break-words py-2 pr-3">
                                  <div className="font-mono text-[12px]">{p.number}</div>{p.buyer_name}
                                  <div className="text-ink-soft">{inr(p.outstanding, 2)} due</div>
                                </td>
                                <td className="py-2 pr-3">
                                  <div className="font-medium first-letter:uppercase">{p.confidence} confidence</div>
                                  <div className="text-ink-soft">{p.reasons.join(". ")}.</div>
                                </td>
                                <td className={cn("figures py-2 pr-2 text-right", !checked && "text-ink-soft")}>{inr(p.amount, 2)}</td>
                              </>
                            ) : <td colSpan={3} className="py-2 text-ink-soft">No match</td>}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              {preview.credits.some((c) => c.reference.startsWith("CSV-")) && <p className="text-ink-soft">CSV identifiers stand in for missing bank references. Identical entries count once.</p>}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-end gap-2">
            {preview && !result && (
              <button type="button" disabled={busy} onClick={() => { setSelected([]); setPreview(null); }} className="h-9 rounded-full border border-border bg-surface px-3.5 text-[13px] text-ink hover:border-ink/25">
                Back
              </button>
            )}
            <button
              type="button"
              disabled={busy || (!result && (preview ? !matches.length : !csv.trim() || csv.length > 2_000_000))}
              onClick={() => result ? close() : run(preview ? apply : check)}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-ink px-4 text-[13px] font-medium text-white hover:bg-khata-deep disabled:opacity-50"
            >
              {busy && <Loader2 className="size-3.5 animate-spin" />}
              {result ? "Done" : preview ? `Apply ${matches.length} · ${inr(matches.reduce((sum, m) => sum + m.amount, 0), 2)}` : "Preview matches"}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

/* ---------------------------------------------------------------- Negotiation limits */

type Limits = { max_instalments: number; latest_days: number; min_today_pct: number; early_discount_pct: number; early_days: number };

/** What the agent may offer on its own when a buyer needs time. Code enforces these; the model never sets numbers. */
export function NegotiationLimits() {
  const [l, setL] = useState<Limits | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    api<{ limits: Limits }>("/api/settings/negotiation").then((r) => setL(r.limits)).catch(() => {});
  }, []);
  if (!l) return null;
  const save = async () => {
    setSaving(true);
    try {
      setL((await api<{ limits: Limits }>("/api/settings/negotiation", { body: l })).limits);
      toast.success("Limits saved. The agent will stay inside them.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };
  const field = (k: keyof Limits, label: string, min: number, max: number, suffix: string) => (
    <label className="flex flex-col gap-1 text-[13px] text-ink-soft">
      {label}
      <span className="flex items-center gap-1.5">
        <input type="number" min={min} max={max} step={k === "early_discount_pct" ? 0.5 : 1} value={l[k]} onChange={(e) => setL({ ...l, [k]: Number(e.target.value) })} className="h-9 w-20 rounded-xl border border-border bg-paper px-2 text-[14px] text-ink" />
        <span>{suffix}</span>
      </span>
    </label>
  );
  return (
    <section aria-labelledby="neg-h" className="rounded-[20px] border border-border bg-surface p-5 md:p-6">
      <h2 id="neg-h" className="text-[18px] font-medium tracking-[-0.025em] text-ink">
        What the agent may offer
      </h2>
      <p className="mt-1 text-[14px] text-ink-soft">When a buyer needs time, the agent proposes a plan inside these limits and the buyer&apos;s yes makes it binding. Anything beyond them waits for you.</p>
      {l.early_discount_pct > 0 && (
        <p className="mt-2 text-[13px] text-ink-soft">
          A {l.early_discount_pct}% discount for paying {l.early_days} days early costs you about{" "}
          <span className="font-medium text-ink">{Math.round((l.early_discount_pct / (100 - l.early_discount_pct)) * (365 / l.early_days) * 1000) / 10}% a year</span>, compared with the interest estimate on the invoice.
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-end gap-5">
        {field("max_instalments", "Most parts", 1, 6, "parts")}
        {field("latest_days", "Finish within", 7, 180, "days")}
        {field("min_today_pct", "At least today", 0, 100, "%")}
        {field("early_discount_pct", "Early-pay discount", 0, 3, "%")}
        {field("early_days", "if paid this early", 1, 30, "days before due")}
        <button type="button" onClick={save} disabled={saving} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-ink px-4 text-[13px] font-medium text-white hover:bg-khata-deep disabled:opacity-60">
          {saving && <Loader2 className="size-3.5 animate-spin" />} Save limits
        </button>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- Reminder experiment */

type ExpRow = { variant: string; buyers: number; reminders: number; paid_within_7d: number; replied_within_7d: number; paid_rate: number | null };
const VARIANT_LABEL: Record<string, string> = {
  control: "Plain reminder",
  owner_name: "Signed by you",
  social_norm: "\"Most buyers pay within N days\"",
  loss_frame: "Possible tax deferral",
};

/** Which reminder wording gets paid faster, measured on this ledger. */
export function ReminderExperiment({ version }: { version: number }) {
  const [d, setD] = useState<{ variants: ExpRow[]; reminders: number; note: string; evidence: { variant: string; source: string; url: string }[] } | null>(null);
  useEffect(() => {
    api<typeof d>("/api/insights/reminders").then(setD).catch(() => {});
  }, [version]);
  if (!d) return null;
  return (
    <section aria-labelledby="exp-h" className="rounded-[20px] border border-border bg-surface p-5 md:p-6">
      <h2 id="exp-h" className="text-[18px] font-medium tracking-[-0.025em] text-ink">
        Which reminder works
      </h2>
      <p className="mt-1 text-[14px] text-ink-soft">Each buyer always gets one wording. Bakaya counts who paid or replied within 7 days of a reminder.</p>
      <div tabIndex={0} role="region" aria-label="Reminder results table" className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[520px] text-left text-[14px]">
          <thead className="text-[12px] text-ink-soft">
            <tr className="border-b border-border">
              <th className="py-2 pr-3 font-normal">Wording</th>
              <th className="py-2 pr-3 text-right font-normal">Buyers</th>
              <th className="py-2 pr-3 text-right font-normal">Reminders</th>
              <th className="py-2 pr-3 text-right font-normal">Paid in 7 days</th>
              <th className="py-2 text-right font-normal">Replied in 7 days</th>
            </tr>
          </thead>
          <tbody>
            {d.variants.map((v) => (
              <tr key={v.variant} className="border-b border-border">
                <td className="py-2 pr-3 text-ink">{VARIANT_LABEL[v.variant] ?? v.variant}</td>
                <td className="py-2 pr-3 text-right figures">{v.buyers}</td>
                <td className="py-2 pr-3 text-right figures">{v.reminders}</td>
                <td className="py-2 pr-3 text-right figures">{v.paid_within_7d}{v.paid_rate !== null ? ` (${Math.round(v.paid_rate * 100)}%)` : ""}</td>
                <td className="py-2 text-right figures">{v.replied_within_7d}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[12px] leading-[1.6] text-ink-soft">
        {d.note} Why these wordings:{" "}
        {d.evidence.map((e, i) => (
          <a key={e.url} href={e.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
            [{i + 1}]
          </a>
        ))}
      </p>
    </section>
  );
}
