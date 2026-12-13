"use client";

import { useState } from "react";
import { Loader2, Mic, Square, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { api, fmtDate, fmtDateTime, LANG_NAME, STAGE_LABEL } from "@/lib/client";
import { addDays } from "@/lib/legal";
import { playAudio, useRecorder, type AudioOut } from "./audio";
import { ActionButton, Chip, fieldClass, Section } from "./section";
import type { Delivery, InvoiceDetail, Message } from "./types";

const LANG_ATTR: Record<string, string> = { "od-IN": "or", "hi-IN": "hi", "bn-IN": "bn", "en-IN": "en" };

const INTENT_LABEL: Record<string, string> = {
  promise_to_pay: "Promise to pay",
  already_paid: "Says already paid",
  partial_payment: "Offers part payment",
  document_request: "Asked for a document",
  dispute: "Dispute",
  needs_time: "Needs more time",
  request_human: "Wants a person",
  refuse: "Refuses",
  stop: "Stop",
  unclear: "Unclear",
  other: "Other",
};

const DELIVERY: Record<Delivery["status"], { label: string; tone: "neutral" | "stamp" | "haldi" | "khata" }> = {
  sent: { label: "Sent on WhatsApp", tone: "stamp" },
  simulated: { label: "Simulated", tone: "neutral" },
  skipped: { label: "Not sent", tone: "haldi" },
  failed: { label: "Failed", tone: "khata" },
};

const stageName = (s: string | null) =>
  s ? (STAGE_LABEL[s] ?? (s === "auto_reply" ? "Agent reply" : s === "document" ? "Document sent" : s.startsWith("nudge") ? "Deadline nudge" : s.replace(/_/g, " "))) : null;

type ReplyResult = {
  intent: string;
  classification: { promise_date?: string | null; dispute_reason?: string | null; reply_english?: string | null } | null;
  sent_document: string | null;
};

export function Thread({
  d,
  busy,
  run,
}: {
  d: InvoiceDetail;
  busy: string | null;
  run: <T>(key: string, fn: () => Promise<T>, success?: string | ((r: T) => string | null)) => Promise<T | undefined>;
}) {
  const [english, setEnglish] = useState(false);
  const [text, setText] = useState("");
  const [result, setResult] = useState<ReplyResult | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);

  const promiseDate = fmtDate(addDays(d.today, 7));
  const chips = [
    `I will pay the full amount by ${promiseDate}.`,
    "STOP",
    "Half the sarees were damaged. We will not pay the full amount.",
    "Please send your GSTIN and bank details.",
  ];

  const rec = useRecorder();
  const [hearing, setHearing] = useState(false);
  // A buyer's voice note: Gnani (or Sarvam) transcribes it, then it is read
  // exactly like a typed reply. No model decides the money.
  const voiceNote = async () => {
    if (rec.recording) {
      const blob = await rec.stop();
      if (!blob || !blob.size) return toast.error("Nothing was recorded. Try again or type the reply.");
      const form = new FormData();
      form.append("audio", blob, "buyer-note.webm");
      setHearing(true);
      try {
        const r = await fetch("/api/intake/transcribe", { method: "POST", body: form });
        const out = await r.json();
        if (!r.ok || !out.transcript) throw new Error(out.error ?? "Could not hear that");
        toast.message(`Heard: “${out.transcript}”`);
        await send(out.transcript);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Could not hear that");
      } finally {
        setHearing(false);
      }
      return;
    }
    try {
      await rec.start();
    } catch {
      toast.error("Microphone is blocked. Allow it in the browser, or type the reply.");
    }
  };

  const send = async (body: string) => {
    if (!body.trim()) return;
    const r = await run<ReplyResult>(
      "reply",
      () => api(`/api/invoices/${d.invoice.id}/reply`, { body: { text: body.trim() } }),
      (r) => `Buyer reply read as: ${INTENT_LABEL[r.intent] ?? r.intent}`,
    );
    if (r) {
      setResult(r);
      setText("");
    }
  };

  const play = async (m: Message) => {
    setPlaying(m.id);
    try {
      const a = await api<AudioOut>("/api/tts", {
        body: { text: m.body.slice(0, 1500), language: m.language ?? "en-IN", invoice_id: d.invoice.id },
      });
      if (!a?.audioBase64) toast.info("No voice available for this message. Read the text instead.");
      else await playAudio(a);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setPlaying(null);
    }
  };

  const msgs = d.messages;
  const buyerLang = d.buyer?.language ?? "en-IN";

  return (
    <Section
      id="messages"
      title="Buyer messages"
      note={`WhatsApp messages go to ${d.buyer?.contact_name || d.invoice.buyer_name}, in ${LANG_NAME[buyerLang] ?? buyerLang}.${
        d.buyer?.whatsapp_opt_in_at ? " The buyer opted in on the pay page." : ""
      }`}
      aside={
        <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-ink-soft select-none">
          <input type="checkbox" checked={english} onChange={(e) => setEnglish(e.target.checked)} className="size-4 accent-[var(--carbon)]" />
          Show English copy
        </label>
      }
    >
      {msgs.length === 0 ? (
        <p className="text-[14px] text-ink-soft">No messages yet. The first one goes out with the invoice.</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {msgs.map((m) => {
            const out = m.direction === "out";
            const lang = m.language ?? buyerLang;
            return (
              <li key={m.id} className={cn("flex", out ? "justify-end" : "justify-start")}>
                <div
                  className={cn(
                    "max-w-[min(34rem,90%)] min-w-0 rounded-2xl px-4 py-3",
                    out ? "rounded-tr-md bg-khata text-white" : "rounded-tl-md bg-paper text-ink",
                  )}
                >
                  <div className={cn("mb-1.5 flex flex-wrap items-center gap-2 text-[12px]", out ? "text-white/70" : "text-ink-soft")}>
                    <span className={cn("font-medium", out ? "text-white" : "text-ink")}>{out ? stageName(m.stage) ?? "Message" : m.channel === "portal" ? "Buyer portal" : "Buyer"}</span>
                    <span className="figures">{fmtDateTime(m.created_at)}</span>
                    {out && m.delivery && (
                      <Chip tone={DELIVERY[m.delivery.status]?.tone ?? "neutral"} className="bg-white/15 text-white">
                        {DELIVERY[m.delivery.status]?.label ?? m.delivery.status}
                      </Chip>
                    )}
                  </div>
                  <p lang={LANG_ATTR[lang]} className="text-[14.5px] leading-[1.65] break-words whitespace-pre-wrap">
                    {m.body}
                  </p>
                  {english && m.body_en && lang !== "en-IN" && (
                    <p className={cn("mt-2 border-t pt-2 text-[13px] leading-[1.6]", out ? "border-white/20 text-white/75" : "border-border text-ink-soft")}>{m.body_en}</p>
                  )}
                  {out && (
                    <button
                      type="button"
                      onClick={() => play(m)}
                      disabled={!!playing}
                      className="mt-2 inline-flex items-center gap-1 text-[12px] text-white/75 transition-colors hover:text-white disabled:opacity-50"
                    >
                      <Volume2 className="size-3.5" aria-hidden /> {playing === m.id ? "Playing…" : "Play"}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <div className="mt-6 rounded-xl bg-paper p-4">
        <p className="text-[14px] font-medium text-ink">Simulate a reply from the buyer</p>
        <p className="mt-0.5 text-[13px] text-ink-soft">
          Type as the buyer, or send a voice note in their language. Bakaya reads the intent: a date becomes a promise, STOP ends all contact, a dispute pauses the ladder.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {chips.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setText(c)}
              className="max-w-full rounded-full border border-border bg-surface px-3 py-1 text-left text-[12px] text-ink transition-colors hover:border-ink/25"
            >
              {c}
            </button>
          ))}
        </div>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            send(text);
          }}
        >
          <label htmlFor="buyer-reply" className="sr-only">
            Buyer reply
          </label>
          <input id="buyer-reply" value={text} onChange={(e) => setText(e.target.value)} placeholder="Reply as the buyer…" className={fieldClass} maxLength={1000} />
          <button
            type="button"
            onClick={voiceNote}
            disabled={hearing || busy === "reply"}
            aria-label={rec.recording ? "Stop and send the voice note" : "Record a voice note as the buyer"}
            className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] disabled:opacity-60", rec.recording ? "border-stamp bg-stamp text-white" : "border-border bg-surface text-ink hover:border-ink/30")}
          >
            {hearing ? <Loader2 className="size-4 animate-spin" /> : rec.recording ? <Square className="size-3.5" /> : <Mic className="size-4" />}
            {rec.recording ? `${rec.seconds}s` : "Voice note"}
          </button>
          <ActionButton type="submit" busy={busy === "reply"} disabled={!text.trim()}>
            {busy === "reply" ? "Reading…" : "Send reply"}
          </ActionButton>
        </form>
        {result && (
          <div className="mt-3 rounded-xl border border-border bg-surface px-3 py-2.5 text-[13px] text-ink">
            <span className="font-medium">Read as: {INTENT_LABEL[result.intent] ?? result.intent}</span>
            {result.classification?.promise_date && <> · promise for {fmtDate(result.classification.promise_date)}</>}
            {result.classification?.dispute_reason && <> · reason: {result.classification.dispute_reason}</>}
            {result.sent_document && <p className="mt-1 text-ink-soft">Sent automatically: {result.sent_document}</p>}
            {result.intent === "already_paid" && <p className="mt-1 text-ink-soft">Check your bank before marking it paid. Bakaya does not trust this claim on its own.</p>}
          </div>
        )}
      </div>
    </Section>
  );
}
