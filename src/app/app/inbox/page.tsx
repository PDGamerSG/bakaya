"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, CircleCheck, Loader2, Mic, Phone, Send, Square } from "lucide-react";
import { cn } from "cn";
import { toast } from "sonner";
import { OwnerChat } from "@/components/app/owner-chat";
import { useShell } from "@/components/app/shell";
import { useRecorder } from "@/components/invoice/audio";
import { eventTime, indiaDay, rupees } from "@/lib/activity";
import { api, fmtDate, LANG_NAME } from "@/lib/client";
import type { Conversation, Thread, ThreadItem } from "@/lib/thread";

export default function InboxPage() {
  const { version, refresh } = useShell();
  const [buyers, setBuyers] = useState<Conversation[] | null>(null);
  const [selected, setSelected] = useState("");
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    api<{ buyers: Conversation[] }>("/api/buyers?inbox=1", { signal: controller.signal })
      .then(({ buyers }) => {
        setBuyers(buyers);
        setSelected((id) => id && !buyers.some((b) => b.id === id) ? "" : id);
        setError(false);
      })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [version]);

  const ownerOpen = selected === "__owner" || !selected;
  const current = buyers?.find((b) => b.id === selected) ?? buyers?.[0];
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-[32px] font-medium tracking-[-0.045em] text-ink md:text-[40px]">Inbox</h1>
      <p className="mb-5 text-sm text-ink-soft">Simulated WhatsApp: in production these go through the WhatsApp Business API.</p>
      {error ? <LoadError retry={refresh} /> : !buyers ? <p role="status">Loading buyers…</p> : !current ? (
        <p className="text-sm text-ink-soft">Your conversations will appear here when you add a buyer.</p>
      ) : (
        <div className="grid gap-6 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:items-start">
          <section aria-label="Conversations" className={cn("overflow-hidden rounded-[20px] border border-border bg-surface", selected && "hidden md:block")}>
            <header className="flex items-center justify-between px-4 py-3">
              <h2 className="eyebrow">Buyers</h2>
              <span className="flex items-center gap-1.5 text-xs text-ink-soft">
                <span className="size-2 rounded-full bg-haldi" /> Needs attention
              </span>
            </header>
            <div className="divide-y divide-border border-t border-border md:max-h-[min(66dvh,620px)] md:overflow-y-auto">
              <button type="button" onClick={() => setSelected("__owner")}
                className={cn("flex w-full items-center gap-3 px-4 py-4 text-left hover:bg-paper", ownerOpen && "md:bg-khata/6")}>
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-khata font-medium text-white" aria-hidden>B</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink">You ↔ Bakaya</span>
                  <span className="mt-0.5 block truncate text-[13px] text-ink-soft">Say a sale or ask about your money</span>
                </span>
                <span className="rounded-full bg-stamp/10 px-2 py-0.5 text-xs font-medium text-stamp">Owner</span>
              </button>
              {buyers.map((b) => (
                <button type="button" key={b.id} onClick={() => setSelected(b.id)}
                  className={cn("flex w-full items-center gap-3 px-4 py-4 text-left hover:bg-paper",
                    !ownerOpen && b.id === current.id && "md:bg-khata/6")}>
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-paper-2 font-medium text-khata" aria-hidden>{b.name.slice(0, 1)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">{b.name}</span>
                    <span className="mt-0.5 block truncate text-[13px] text-ink-soft">{b.preview || "No messages yet"}</span>
                  </span>
                  {b.attention > 0 && (
                    <span className="rounded-full bg-haldi px-2 py-0.5 text-xs font-medium text-white">
                      {b.attention}<span className="sr-only"> needing attention</span>
                    </span>
                  )}
                </button>
              ))}
            </div>
          </section>
          <div className={cn(!selected && "hidden md:block")}>
            {ownerOpen ? (
              <OwnerChat selected={!!selected} back={() => setSelected("")} />
            ) : (
              <ConversationView key={current.id} selected={!!selected} buyer={current} back={() => setSelected("")} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function LoadError({ retry }: { retry: () => void }) {
  return (
    <p role="alert" className="p-4 text-sm text-ink-soft">
      Couldn’t load messages. <button onClick={retry} className="text-carbon underline">Try again</button>
    </p>
  );
}

function ConversationView({ buyer, selected, back }: { buyer: Conversation; selected: boolean; back: () => void }) {
  const { version, refresh } = useShell();
  const [thread, setThread] = useState<Thread | null>(null);
  const [error, setError] = useState(false);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState("");
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    api<Thread>(`/api/buyers/${buyer.id}/thread`, { signal: controller.signal })
      .then((result) => { setThread(result); setError(false); })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [buyer.id, version]);

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [thread, selected]);

  const rec = useRecorder();
  async function reply(text = draft) {
    if (!thread?.invoice || !text.trim() || sending) return;
    setSending(true);
    try {
      await api(`/api/invoices/${thread.invoice.id}/reply`, { body: { text: text.trim() } });
      setDraft("");
      setThread(null);
      refresh();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  // A voice note from the buyer: transcribed by Gnani (or Sarvam), then read
  // exactly like a typed reply.
  async function voiceNote() {
    if (!rec.recording) {
      try {
        await rec.start();
      } catch {
        toast.error("Microphone is blocked. Allow it in the browser, or type the reply.");
      }
      return;
    }
    const blob = await rec.stop();
    if (!blob?.size) return void toast.error("Nothing was recorded. Try again or type the reply.");
    const form = new FormData();
    form.append("audio", blob, "buyer-note.webm");
    setSending(true);
    let transcript = "";
    try {
      const r = await fetch("/api/intake/transcribe", { method: "POST", body: form });
      const out = await r.json();
      if (!r.ok || !out.transcript) throw new Error(out.error ?? "Could not hear that");
      transcript = out.transcript;
      toast.message(`Heard: “${transcript}”`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not hear that");
    } finally {
      setSending(false);
    }
    if (transcript) await reply(transcript);
  }

  return (
    <section aria-label={`Conversation with ${buyer.name}`}
      className="mx-auto flex h-[clamp(390px,calc(100dvh-255px),700px)] max-w-[460px] flex-col overflow-hidden rounded-[28px] border-4 border-ink bg-paper-2 shadow-sm md:h-[min(73dvh,700px)]">
      <header className="flex items-center gap-3 bg-surface px-4 py-3">
        <button type="button" onClick={back} aria-label="Back to buyers" className="grid size-9 shrink-0 place-items-center rounded-full bg-paper md:hidden">
          <ArrowLeft className="size-4" />
        </button>
        <div className="min-w-0">
          <h2 className="truncate text-[15px] font-medium text-ink">{buyer.name}</h2>
          <p className="text-xs text-ink-soft">{LANG_NAME[buyer.language]}</p>
        </div>
      </header>
      {error ? <LoadError retry={refresh} /> : !thread ? <p role="status" className="p-4 text-sm text-ink-soft">Loading messages…</p> : (
        <>
          <div tabIndex={0} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3" ref={log} role="log" aria-label="Message history">
            {!thread.items.length && <p className="text-center text-sm text-ink-soft">No messages yet.</p>}
            {thread.items.map((item, i) => {
              const day = indiaDay(item.at);
              return (
                <div key={item.id}>
                  {(!i || indiaDay(thread.items[i - 1].at) !== day) &&
                    <p className="my-3 text-center text-xs text-ink-soft">{fmtDate(day)}</p>}
                  <Bubble item={item} />
                </div>
              );
            })}
          </div>
          <footer className="bg-surface p-3">
            {thread.invoice ? (
              <form onSubmit={(e) => { e.preventDefault(); void reply(); }}>
                <label htmlFor="buyer-reply" className="mb-2 block wrap-anywhere text-xs text-ink-soft">
                  Reply as buyer · Oldest open invoice <span className="font-mono">{thread.invoice.number}</span>
                </label>
                <div className="flex gap-2">
                  <input id="buyer-reply" className="h-10 min-w-0 flex-1 rounded-xl border border-border px-3 text-ink focus:border-carbon md:text-sm"
                    placeholder={rec.recording ? `Recording… ${rec.seconds}s` : "Type or record a buyer reply…"} maxLength={1000} value={draft} disabled={sending || rec.recording} onChange={(e) => setDraft(e.target.value)} />
                  <button type="button" onClick={() => void voiceNote()} disabled={sending}
                    aria-label={rec.recording ? "Stop and send the voice note" : "Record a voice note as the buyer"}
                    className={cn("grid size-10 shrink-0 place-items-center rounded-full border disabled:opacity-50", rec.recording ? "border-stamp bg-stamp text-white" : "border-border bg-surface text-ink hover:border-ink/30")}>
                    {sending && !draft.trim() ? <Loader2 className="size-4 animate-spin" /> : rec.recording ? <Square className="size-3.5" /> : <Mic className="size-4" />}
                  </button>
                  <button aria-label="Send as buyer" disabled={!draft.trim() || sending}
                    className="grid size-10 place-items-center rounded-full bg-khata text-white hover:bg-khata-deep disabled:opacity-50">
                    <Send className="size-4" />
                  </button>
                </div>
              </form>
            ) : <p className="p-1 text-center text-sm text-ink-soft">No open invoice to reply to.</p>}
          </footer>
        </>
      )}
    </section>
  );
}

function Bubble({ item }: { item: ThreadItem }) {
  const [english, setEnglish] = useState(false);
  const outbound = item.type === "message" && item.direction === "out";
  return (
    <div className={cn("w-fit max-w-[90%] rounded-2xl bg-surface px-3 py-2.5 text-sm wrap-anywhere text-ink shadow-xs",
      item.type !== "message" ? "mx-auto" : outbound ? "ml-auto rounded-br-sm bg-khata text-white" : "rounded-bl-sm")}>
      {item.type === "payment" ? (
        <p className="flex items-center gap-1.5 font-medium text-stamp">
          <CircleCheck className="size-4 shrink-0" /> {item.partial ? "Part payment" : "Payment"} received · {rupees(item.amount)}
        </p>
      ) : item.type === "call" ? (
        <details>
          <summary className="cursor-pointer font-medium">
            <Phone className="mr-1 inline size-3.5" /> {item.status === "live" ? "Call in progress" : "Call transcript"}
          </summary>
          {item.turns.map((turn, i) => (
            <p key={i} className="mt-2 text-[13px]"><strong>{turn.role === "agent" ? "Bakaya" : "Buyer"}</strong> · {turn.text}</p>
          ))}
        </details>
      ) : (
        <>
          <span className="sr-only">{outbound ? "Bakaya" : "Buyer"}</span>
          <p dir="auto" className="whitespace-pre-wrap">{english ? item.body_en : item.body}</p>
          {outbound && item.body_en && item.body_en !== item.body && (
            <button type="button" className="mt-2 text-xs font-medium underline underline-offset-4" onClick={() => setEnglish(!english)}>
              {english ? "Original" : "English"}
            </button>
          )}
          {outbound && (item.delivery === "failed" || item.delivery === "skipped") && <p className="mt-1 text-xs">Not sent · {item.delivery}</p>}
        </>
      )}
      {item.type !== "payment" && item.intent && (
        <span className="mt-2 inline-block rounded-full bg-khata/8 px-2 py-1 text-xs font-medium text-khata">{item.intent}</span>
      )}
      <div className={cn("mt-1.5 flex flex-wrap items-baseline justify-between gap-x-3 text-[11px]", outbound ? "text-white/85" : "text-ink-soft")}>
        <Link className="font-mono hover:underline" href={`/app/invoices/${item.invoice_id}`}>{item.invoice_number}</Link>
        <time dateTime={item.at}>{eventTime(item.at)}</time>
      </div>
    </div>
  );
}
