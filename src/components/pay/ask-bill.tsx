"use client";

import { useState } from "react";
import { Loader2, Mic, Send, Square, Volume2 } from "lucide-react";
import { cn } from "cn";
import { toast } from "sonner";
import { playAudio, useRecorder, type AudioOut } from "@/components/invoice/audio";
import { useBuyerText } from "./buyer-frame";

const LABEL: Record<string, { title: string; hint: string; placeholder: string; mic: string; stop: string; send: string; error: string }> = {
  en: { title: "Ask about this bill", hint: "Speak or type, in your language: how much is left, the due date, interest, how to pay.", placeholder: "e.g. How much is left?", mic: "Ask by voice", stop: "Stop and ask", send: "Ask", error: "Could not answer that. Try again or type it." },
  hi: { title: "इस बिल के बारे में पूछें", hint: "अपनी भाषा में बोलें या लिखें: कितना बाकी है, देय तारीख, ब्याज, भुगतान कैसे करें।", placeholder: "जैसे: कितना बाकी है?", mic: "बोलकर पूछें", stop: "रोकें और पूछें", send: "पूछें", error: "जवाब नहीं मिल सका। फिर कोशिश करें या लिखें।" },
  od: { title: "ଏହି ବିଲ୍ ବିଷୟରେ ପଚାରନ୍ତୁ", hint: "ନିଜ ଭାଷାରେ କୁହନ୍ତୁ କିମ୍ବା ଲେଖନ୍ତୁ: କେତେ ବାକି, ଦେୟ ତାରିଖ, ସୁଧ, କିପରି ଦେବେ।", placeholder: "ଯେପରି: କେତେ ବାକି ଅଛି?", mic: "କହି ପଚାରନ୍ତୁ", stop: "ବନ୍ଦ କରି ପଚାରନ୍ତୁ", send: "ପଚାରନ୍ତୁ", error: "ଉତ୍ତର ମିଳିଲା ନାହିଁ। ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।" },
  bn: { title: "এই বিল নিয়ে জিজ্ঞেস করুন", hint: "নিজের ভাষায় বলুন বা লিখুন: কত বাকি, শেষ তারিখ, সুদ, কীভাবে দেবেন।", placeholder: "যেমন: কত বাকি আছে?", mic: "বলে জিজ্ঞেস করুন", stop: "থামিয়ে জিজ্ঞেস করুন", send: "জিজ্ঞেস করুন", error: "উত্তর দেওয়া গেল না। আবার চেষ্টা করুন।" },
};

type Answer = { question: string; answer: string; audio: AudioOut };

/** Buyer asks a question about this bill by voice or text; the answer is read aloud. */
export function AskBill({ token }: { token: string }) {
  const { lang } = useBuyerText();
  const L = LABEL[String(lang).slice(0, 2)] ?? LABEL.en;
  const rec = useRecorder();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState<Answer | null>(null);

  async function ask(init: RequestInit) {
    setBusy(true);
    try {
      const r = await fetch(`/api/pay/${token}/ask`, { method: "POST", ...init });
      const out = await r.json();
      if (!r.ok) throw new Error(out.error ?? L.error);
      setReply(out);
      setText("");
      void playAudio(out.audio);
    } catch (e) {
      toast.error(e instanceof Error && e.message ? e.message : L.error);
    } finally {
      setBusy(false);
    }
  }

  async function voice() {
    if (!rec.recording) {
      try {
        await rec.start();
      } catch {
        toast.error(L.error);
      }
      return;
    }
    const blob = await rec.stop();
    if (!blob?.size) return void toast.error(L.error);
    const form = new FormData();
    form.append("audio", blob, "question.webm");
    await ask({ body: form });
  }

  return (
    <section aria-label={L.title} className="mt-6 rounded-2xl border border-border bg-surface p-5 md:p-6">
      <h2 className="text-[16px] font-semibold text-ink">{L.title}</h2>
      <p className="mt-1 text-[13px] text-ink-soft">{L.hint}</p>
      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) void ask({ headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) }); }}>
        <button type="button" onClick={() => void voice()} disabled={busy} aria-label={rec.recording ? L.stop : L.mic}
          className={cn("inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] disabled:opacity-60", rec.recording ? "border-stamp bg-stamp text-white" : "border-border bg-surface text-ink hover:border-ink/30")}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : rec.recording ? <Square className="size-3.5" /> : <Mic className="size-4" />}
          {rec.recording ? `${rec.seconds}s` : L.mic}
        </button>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} placeholder={L.placeholder} aria-label={L.title} disabled={busy || rec.recording}
          className="h-10 min-w-0 flex-1 rounded-xl border border-border px-3 text-[14px] text-ink outline-none focus:border-ink/40" />
        <button type="submit" disabled={busy || !text.trim()} aria-label={L.send} className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-white disabled:opacity-50">
          <Send className="size-4" />
        </button>
      </form>
      {reply && (
        <div role="status" className="mt-4 space-y-2 text-[14px]">
          <p className="text-ink-soft">“{reply.question}”</p>
          <p className="flex items-start gap-2 rounded-xl bg-paper px-3 py-2 text-ink">
            <span className="flex-1">{reply.answer}</span>
            {reply.audio && (
              <button type="button" onClick={() => void playAudio(reply.audio)} aria-label="Play the answer again" className="mt-0.5 text-ink-soft hover:text-ink">
                <Volume2 className="size-4" />
              </button>
            )}
          </p>
        </div>
      )}
    </section>
  );
}
