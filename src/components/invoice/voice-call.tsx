"use client";

import { recordingWav } from "@/lib/recording";

import { useEffect, useRef, useState } from "react";
import { IndianRupee, Mic, PhoneCall, PhoneOff, Square, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Stamp } from "@/components/brand/stamp";
import { api, fmtDate, fmtDateTime, LANG_NAME } from "@/lib/client";
import { playAudio, stopAudio, useRecorder, type AudioOut } from "./audio";
import { ActionButton, Chip, Section } from "./section";
import type { Call, CallTurn, InvoiceDetail } from "./types";

type StartRes = { call_id: string; language: string; agent_text: string; audio: AudioOut };
type TurnRes = {
  heard: string;
  heard_language?: string;
  intent: string;
  promise_date: string | null;
  promise_amount: number | null;
  dispute_reason: string | null;
  reply: string;
  reply_english: string;
  end_call: boolean;
  call_status: "live" | "ended";
  audio: AudioOut;
};

const INTENT: Record<string, string> = {
  promise_to_pay: "Promise to pay",
  already_paid: "Says already paid",
  partial_payment: "Part payment",
  document_request: "Document request",
  dispute: "Dispute",
  pay_link_sent: "Pay link sent",
  paid_on_call: "Paid",
  part_paid_on_call: "Part paid",
  needs_time: "Needs time",
  request_human: "Wants a person",
  refuse: "Refuses",
  stop: "Stop",
  unclear: "Unclear",
  other: "Other",
};

const LANG_ATTR: Record<string, string> = { "od-IN": "or", "hi-IN": "hi", "bn-IN": "bn", "en-IN": "en" };

type LiveTurn = CallTurn & { key: number };

/**
 * The AI voice call, run in the browser. The owner plays the buyer: speak into
 * the mic, or type. The agent's replies play aloud when voice is configured.
 */
export function VoiceCall({ d, onChange }: { d: InvoiceDetail; onChange: () => Promise<unknown> | void }) {
  const inv = d.invoice;
  const [live, setLive] = useState<{ id: string; language: string } | null>(null);
  // After the call ends, its transcript stays on screen until the owner closes it.
  const [ended, setEnded] = useState(false);
  const [turns, setTurns] = useState<LiveTurn[]>([]);
  const [promise, setPromise] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | "start" | "turn" | "end">(null);
  const [speaking, setSpeaking] = useState(false);
  const [typed, setTyped] = useState("");
  const [payUrl, setPayUrl] = useState<string | null>(null);
  const [paidOnCall, setPaidOnCall] = useState(false);
  const rec = useRecorder();
  const seq = useRef(0);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => () => stopAudio(), []);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [turns.length]);

  const push = (t: CallTurn) => setTurns((xs) => [...xs, { ...t, key: ++seq.current }]);

  // While the call is live, watch for the payment: the agent thanks the buyer the moment it lands.
  useEffect(() => {
    if (!live || ended || paidOnCall) return;
    let stop = false;
    const tick = async () => {
      try {
        const r = await api<{ ack: { agent_text: string; agent_english: string | null; audio: AudioOut } | null; paid_on_call: boolean }>(`/api/invoices/${inv.id}/call/${live.id}/status`);
        if (stop || !r.ack) return;
        setPaidOnCall(r.paid_on_call);
        push({ role: "agent", text: r.ack.agent_text, english: r.ack.agent_english, intent: r.paid_on_call ? "paid_on_call" : "part_paid_on_call" });
        toast.success(r.paid_on_call ? "Paid during the call" : "Part payment recorded during the call");
        void onChange();
        await playAudio(r.ack.audio);
      } catch {
        /* keep polling */
      }
    };
    const t = setInterval(tick, 3000);
    return () => {
      stop = true;
      clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, ended, paidOnCall, inv.id]);

  const sendPayLink = async () => {
    if (!live) return;
    try {
      const r = await api<{ agent_text: string; agent_english: string | null; pay_url: string; audio: AudioOut }>(`/api/invoices/${inv.id}/call/${live.id}/pay-link`, { body: {} });
      push({ role: "agent", text: r.agent_text, english: r.agent_english, intent: "pay_link_sent" });
      setPayUrl(r.pay_url);
      await speak(r.audio);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const speak = async (a: AudioOut) => {
    if (!a?.audioBase64) return;
    setSpeaking(true);
    await playAudio(a);
    setSpeaking(false);
  };

  const start = async () => {
    setBusy("start");
    setPayUrl(null);
    setPaidOnCall(false);
    setTurns([]);
    setPromise(null);
    setEnded(false);
    try {
      const r = await api<StartRes>(`/api/invoices/${inv.id}/call`, { body: {} });
      setLive({ id: r.call_id, language: r.language });
      push({ role: "agent", text: r.agent_text });
      if (!r.audio) toast.info("Voice is not configured on this server. The call runs as text.");
      setBusy(null);
      await speak(r.audio);
    } catch (e) {
      const err = e as Error & { status?: number };
      if (err.status === 409 || err.status === 429) toast.error("The call cannot start", { description: err.message });
      else toast.error(err.message);
      setBusy(null);
    }
  };

  const end = async () => {
    if (!live) return;
    stopAudio();
    setBusy("end");
    try {
      await api(`/api/invoices/${inv.id}/call/${live.id}/end`, { body: {} });
      toast.success("Call ended and logged");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setEnded(true);
      setBusy(null);
      await onChange();
    }
  };

  const close = () => {
    setLive(null);
    setEnded(false);
    setTurns([]);
    setPromise(null);
  };

  const sendTurn = async (input: { audio?: Blob; text?: string }) => {
    if (!live) return;
    stopAudio();
    setBusy("turn");
    const form = new FormData();
    if (input.text) form.append("text", input.text);
    try {
      if (input.audio) form.append("audio", await recordingWav(input.audio), "buyer.wav");
      const r = await api<TurnRes>(`/api/invoices/${inv.id}/call/${live.id}/turn`, { form });
      push({ role: "buyer", text: r.heard || input.text || "…", intent: r.intent });
      push({ role: "agent", text: r.reply, english: r.reply_english });
      if (r.promise_date) setPromise(r.promise_date);
      setTyped("");
      setBusy(null);
      if (r.call_status === "ended") {
        // The server has already closed the call and marked the ladder step done.
        setEnded(true);
        await onChange();
      }
      await speak(r.audio);
    } catch (e) {
      toast.error((e as Error).message);
      setBusy(null);
    }
  };

  const toggleMic = async () => {
    if (rec.recording) {
      const blob = await rec.stop();
      if (blob && blob.size > 0) await sendTurn({ audio: blob });
      else toast.error("Nothing was recorded. Try again or type the reply.");
      return;
    }
    try {
      stopAudio();
      await rec.start();
    } catch {
      toast.error("Microphone is blocked. Allow it in the browser, or type the reply.");
    }
  };

  const past = d.calls.filter((c) => c.id !== live?.id).reverse();
  const closed = ["paid", "stopped"].includes(inv.status);
  const buyerLang = d.buyer?.language ?? "en-IN";

  return (
    <Section
      id="call"
      title="Voice call"
      note={`An assistant calls ${d.buyer?.contact_name || inv.buyer_name} in ${LANG_NAME[buyerLang] ?? buyerLang}. It says up front that it is automated, asks for a payment date and offers a human callback. You play the buyer here.`}
      aside={
        (!live || ended) && !closed ? (
          <ActionButton tone="khata" busy={busy === "start"} onClick={start}>
            <PhoneCall aria-hidden /> {busy === "start" ? "Calling…" : past.length ? "Call again" : "Start the call"}
          </ActionButton>
        ) : null
      }
    >
      {live && (
        <div className="overflow-hidden rounded-xl border border-border bg-surface text-ink">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-3">
              <span className="relative flex size-2.5 shrink-0">
                {!ended && <span className="absolute inline-flex size-full rounded-full bg-stamp opacity-50 motion-safe:animate-ping" />}
                <span className={cn("relative inline-flex size-2.5 rounded-full", ended ? "bg-ink/25" : "bg-stamp")} />
              </span>
              <p className="min-w-0 text-[14px] font-medium">
                {ended ? "Call ended with" : "Live call with"} {d.buyer?.contact_name || inv.buyer_name}
                <span className="font-normal text-ink-soft"> · {LANG_NAME[live.language] ?? live.language}</span>
              </p>
            </div>
            {ended ? (
              <button
                type="button"
                onClick={close}
                className="inline-flex h-8 items-center rounded-full border border-border bg-surface px-3.5 text-[13px] font-medium text-ink transition-colors hover:border-ink/25"
              >
                Close
              </button>
            ) : (
            <button
              type="button"
              onClick={() => end()}
              disabled={busy === "end"}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-danger px-3.5 text-[13px] font-medium text-white transition-[background-color,transform] hover:bg-danger/90 active:scale-[0.97] disabled:opacity-60"
            >
              <PhoneOff className="size-4" aria-hidden /> {busy === "end" ? "Hanging up…" : "Hang up"}
            </button>
            )}
          </div>

          {promise && (
            <div className="flex flex-wrap items-center gap-3 border-b border-border bg-carbon/[0.05] px-4 py-3 sm:px-5">
              <Stamp tone="promised" slam className="text-[12px]">
                Promised
              </Stamp>
              <p className="text-[14px]">
                Payment promised for <span className="font-medium figures">{fmtDate(promise)}</span>
              </p>
            </div>
          )}

          {paidOnCall && (
            <div className="flex flex-wrap items-center gap-3 border-b border-border bg-stamp/[0.06] px-4 py-3 sm:px-5">
              <Stamp tone="paid" slam className="text-[12px]">
                Paid
              </Stamp>
              <p className="text-[14px]">Paid while the buyer was on the call.</p>
            </div>
          )}
          {payUrl && !paidOnCall && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-paper px-4 py-3 text-[14px] sm:px-5">
              <span>Pay link sent. Play the buyer: open it, pay, and listen to the agent confirm.</span>
              <a href={new URL(payUrl).pathname} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center rounded-full border border-border bg-surface px-3.5 text-[13px] font-medium text-ink transition-colors hover:border-ink/25">
                Open the buyer&apos;s pay page
              </a>
            </div>
          )}

          <ol tabIndex={0} className="max-h-[420px] space-y-3 overflow-y-auto px-4 py-4 sm:px-5" aria-live="polite">
            {turns.map((t) => (
              <li key={t.key} className={cn("flex", t.role === "agent" ? "justify-end" : "justify-start")}>
                <div
                  className={cn(
                    "max-w-[85%] min-w-0 rounded-2xl px-3.5 py-2.5",
                    t.role === "agent" ? "rounded-tr-md bg-khata text-white" : "rounded-tl-md bg-paper text-ink",
                  )}
                >
                  <p className={cn("mb-1 text-[11px]", t.role === "agent" ? "text-white/70" : "text-ink-soft")}>
                    {t.role === "agent" ? "Assistant" : "Buyer (you)"}
                    {t.intent && <> · {INTENT[t.intent] ?? t.intent}</>}
                  </p>
                  <p lang={LANG_ATTR[live.language]} className="text-[14.5px] leading-[1.6] break-words">
                    {t.text}
                  </p>
                  {t.english && live.language !== "en-IN" && (
                    <p className={cn("mt-1.5 text-[12px] leading-[1.5]", t.role === "agent" ? "text-white/75" : "text-ink-soft")}>{t.english}</p>
                  )}
                </div>
              </li>
            ))}
            {busy === "turn" && <li className="text-[13px] text-ink-soft">Listening and thinking…</li>}
            {speaking && (
              <li className="flex items-center justify-end gap-1.5 text-[13px] text-ink-soft">
                <Volume2 className="size-3.5" aria-hidden /> Assistant is speaking
              </li>
            )}
            <div ref={endRef} />
          </ol>

          {!ended && (
          <div className="flex flex-wrap items-center gap-2.5 border-t border-border bg-paper/60 px-4 py-4 sm:px-5">
            <button
              type="button"
              onClick={toggleMic}
              disabled={busy === "turn"}
              aria-pressed={rec.recording}
              className={cn(
                "inline-flex h-10 items-center gap-2 rounded-full px-4 text-[14px] font-medium transition-[background-color,transform] active:scale-[0.97] disabled:opacity-50",
                rec.recording ? "bg-danger text-white" : "bg-ink text-white hover:bg-khata-deep",
              )}
            >
              {rec.recording ? <Square className="size-4" aria-hidden /> : <Mic className="size-4" aria-hidden />}
              {rec.recording ? `Stop and send · ${rec.seconds}s` : "Speak as the buyer"}
            </button>
            {!payUrl && !paidOnCall && (
              <button
                type="button"
                onClick={sendPayLink}
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-stamp px-4 text-[14px] font-medium text-white transition-[background-color,transform] hover:bg-stamp/90 active:scale-[0.97]"
              >
                <IndianRupee className="size-4" aria-hidden /> Send pay link now
              </button>
            )}
            <form
              className="flex min-w-[min(240px,100%)] flex-1 gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (typed.trim()) sendTurn({ text: typed.trim() });
              }}
            >
              <label htmlFor="call-typed" className="sr-only">
                Type the buyer&apos;s reply
              </label>
              <input
                id="call-typed"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder="Or type the buyer's reply"
                className="h-10 w-full min-w-0 rounded-xl border border-border bg-surface px-3 text-[14px] text-ink outline-none transition-colors placeholder:text-ink-soft/60 focus:border-carbon"
              />
              <button
                type="submit"
                disabled={!typed.trim() || busy === "turn"}
                className="h-10 shrink-0 rounded-full border border-border bg-surface px-4 text-[14px] font-medium text-ink transition-colors hover:border-ink/25 disabled:opacity-40"
              >
                Send
              </button>
            </form>
          </div>
          )}
        </div>
      )}

      {!live && closed && past.length === 0 && <p className="text-[14px] text-ink-soft">No call needed. This invoice is {inv.status}.</p>}
      {!live && !closed && past.length === 0 && (
        <p className="text-[14px] text-ink-soft">No calls yet. The ladder suggests a call 7 days after the due date.</p>
      )}

      {past.length > 0 && (
        <ul className={cn("space-y-3", live && "mt-6")}>
          {past.map((c) => (
            <PastCall key={c.id} c={c} />
          ))}
        </ul>
      )}
    </Section>
  );
}

function PastCall({ c }: { c: Call }) {
  return (
    <li>
      <details className="group rounded-xl border border-border bg-surface px-4 py-3 transition-colors open:bg-paper/40 hover:border-ink/20">
        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 text-[14px]">
          <span className="font-medium text-ink">Call on {fmtDateTime(c.created_at)}</span>
          <Chip tone={c.status === "live" ? "haldi" : "neutral"}>{c.status === "live" ? "Not hung up" : "Ended"}</Chip>
          {c.outcome && <Chip tone={c.outcome === "promise_to_pay" ? "carbon" : "neutral"}>{INTENT[c.outcome] ?? c.outcome}</Chip>}
          {c.promise_date && <span className="text-[13px] text-carbon">Promised {fmtDate(c.promise_date)}</span>}
          <span className="ml-auto text-[12px] text-ink-soft group-open:hidden">{c.turns.length} turns · show</span>
        </summary>
        <ol className="mt-3 space-y-2 border-t border-border pt-3">
          {c.turns.map((t, i) => (
            <li key={i} className="text-[14px] leading-[1.55]">
              <span className={cn("font-medium", t.role === "agent" ? "text-carbon" : "text-ink")}>{t.role === "agent" ? "Assistant" : "Buyer"}: </span>
              <span lang={LANG_ATTR[c.language]} className="text-ink">
                {t.text}
              </span>
              {t.english && c.language !== "en-IN" && <span className="block text-[12px] text-ink-soft">{t.english}</span>}
            </li>
          ))}
        </ol>
      </details>
    </li>
  );
}
