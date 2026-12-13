"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Loader2, Mic, Send, Square, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { useShell } from "@/components/app/shell";
import { api } from "@/lib/client";

type Msg = { from: "owner" | "bakaya"; text: string; kind?: string; language?: string; invoiceId?: string };

const SAMPLES = [
  "Puri Saree Emporium ko 40 Bomkai saree 6200 rate pe, GST 5%, 30 din ka udhaar",
  "Shree Ram ko pichhli baar jaisa bhejo",
  "Who owes me the most?",
  "ମୋତେ କିଏ ସବୁଠୁ ଅଧିକ ଦେବାକୁ ଅଛି?",
];

/** The owner's own WhatsApp-style chat with Bakaya: say a sale, confirm it, or ask a question. */
export function OwnerChat({ back, selected }: { back: () => void; selected: boolean }) {
  const { refresh } = useShell();
  const [msgs, setMsgs] = useState<Msg[]>([
    { from: "bakaya", text: "Namaste! Send me a sale by voice or text and I will make the invoice for you to confirm. You can also ask about your money, in Odia, Hindi, Bengali or English." },
  ]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [msgs]);

  async function speak(reply: string, language?: string) {
    try {
      const out = await api<{ audioBase64: string; mime: string }>("/api/tts", { method: "POST", body: { text: reply.slice(0, 480), language: language ?? "en-IN" } });
      await new Audio(`data:${out.mime};base64,${out.audioBase64}`).play();
    } catch {
      /* speech is optional */
    }
  }

  async function send(message: string, opts: { voice?: boolean; language?: string } = {}) {
    const t = message.trim();
    if (!t || busy) return;
    setMsgs((m) => [...m, { from: "owner", text: t }]);
    setText("");
    setBusy(true);
    try {
      const r = await api<{ kind: string; reply: string; language: string; invoice_id?: string }>("/api/owner-chat", {
        method: "POST",
        body: { text: t, language: opts.language ?? null },
      });
      setMsgs((m) => [...m, { from: "bakaya", text: r.reply, kind: r.kind, language: r.language, invoiceId: r.invoice_id }]);
      if (r.kind === "created" || r.kind === "recorded") refresh();
      if (opts.voice) speak(r.reply, r.language);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Bakaya could not answer");
    } finally {
      setBusy(false);
    }
  }

  async function toggleMic() {
    if (recording) {
      rec.current?.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunks.current = [];
      mr.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      mr.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        setRecording(false);
        const blob = new Blob(chunks.current, { type: mr.mimeType || "audio/webm" });
        const form = new FormData();
        form.append("audio", blob, "note.webm");
        setBusy(true);
        try {
          const r = await fetch("/api/intake/transcribe", { method: "POST", body: form });
          const d = await r.json();
          if (!r.ok || !d.transcript) throw new Error(d.error ?? "Could not hear that");
          setBusy(false);
          await send(d.transcript, { voice: true, language: d.language ?? undefined });
        } catch (e) {
          setBusy(false);
          toast.error(e instanceof Error ? e.message : "Could not hear that");
        }
      };
      rec.current = mr;
      mr.start();
      setRecording(true);
    } catch {
      toast.error("Microphone not available. Type the sale instead.");
    }
  }

  return (
    <section aria-label="Your chat with Bakaya" className="overflow-hidden rounded-[28px] border-[6px] border-ink bg-[#efe9df]">
      <header className="flex items-center gap-3 bg-ink px-4 py-3 text-white">
        {selected && (
          <button type="button" onClick={back} className="md:hidden" aria-label="Back to conversations">
            <ArrowLeft className="size-5" />
          </button>
        )}
        <span className="grid size-9 place-items-center rounded-full bg-khata font-semibold">B</span>
        <span className="min-w-0">
          <span className="block text-[15px] font-medium">Bakaya</span>
          <span className="block text-[12px] text-white/60">Your receivables agent · voice or text</span>
        </span>
      </header>
      <div tabIndex={0} className="max-h-[min(58dvh,540px)] min-h-[360px] space-y-2.5 overflow-y-auto px-3 py-4">
        {msgs.map((m, k) => (
          <div key={k} className={cn("flex", m.from === "owner" ? "justify-end" : "justify-start")}>
            <div
              className={cn(
                "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[14px] leading-[1.5] shadow-sm",
                m.from === "owner" ? "rounded-br-sm bg-[#d9fdd3] text-ink" : "rounded-bl-sm bg-white text-ink",
                m.kind === "draft" && "border border-haldi/40",
              )}
            >
              <p className="whitespace-pre-wrap">{m.text}</p>
              {m.from === "bakaya" && k > 0 && (
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  {m.kind === "draft" && (
                    <>
                      <button type="button" disabled={busy} onClick={() => send("HAAN")} className="rounded-full bg-stamp px-3 py-1 text-[12px] font-medium text-white disabled:opacity-60">HAAN</button>
                      <button type="button" disabled={busy} onClick={() => send("NAHI")} className="rounded-full bg-paper px-3 py-1 text-[12px] text-ink disabled:opacity-60">NAHI</button>
                    </>
                  )}
                  {m.invoiceId && (
                    <a href={`/app/invoices/${m.invoiceId}`} className="text-[12px] font-medium text-carbon underline underline-offset-2">Open invoice</a>
                  )}
                  <button type="button" onClick={() => speak(m.text, m.language)} className="text-ink-soft hover:text-ink" aria-label="Read aloud">
                    <Volume2 className="size-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
        {busy && (
          <div className="flex justify-start">
            <span className="rounded-2xl rounded-bl-sm bg-white px-3.5 py-2.5 text-ink-soft shadow-sm"><Loader2 className="size-4 animate-spin" /></span>
          </div>
        )}
        <div ref={end} />
      </div>
      <div className="flex flex-wrap gap-1.5 px-3 pb-2">
        {SAMPLES.map((s) => (
          <button key={s} type="button" disabled={busy} onClick={() => send(s)} className="max-w-full truncate rounded-full bg-white/80 px-2.5 py-1 text-[12px] text-ink-soft hover:text-ink disabled:opacity-60">
            {s}
          </button>
        ))}
      </div>
      <form
        className="flex items-center gap-2 bg-[#f0f0f0] px-3 py-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type a sale, a payment received, or a question"
          aria-label="Message to Bakaya"
          className="min-w-0 flex-1 rounded-full bg-white px-4 py-2.5 text-[14px] text-ink outline-none"
        />
        {text.trim() ? (
          <button type="submit" disabled={busy} className="grid size-10 place-items-center rounded-full bg-stamp text-white disabled:opacity-60" aria-label="Send">
            <Send className="size-4" />
          </button>
        ) : (
          <button type="button" onClick={toggleMic} disabled={busy && !recording} className={cn("grid size-10 place-items-center rounded-full text-white disabled:opacity-60", recording ? "bg-danger" : "bg-stamp")} aria-label={recording ? "Stop recording" : "Record a voice note"}>
            {recording ? <Square className="size-4" /> : <Mic className="size-4" />}
          </button>
        )}
      </form>
      <p className="bg-[#f0f0f0] px-4 pb-2.5 text-[11px] text-ink-soft">Simulated WhatsApp. In production the owner messages Bakaya&apos;s WhatsApp Business number.</p>
    </section>
  );
}
