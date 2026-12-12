"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { useShell } from "@/components/app/shell";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DraftForm, type CreatePayload } from "@/components/intake/draft-form";
import { FieldLabel, NativeSelect } from "@/components/intake/field";
import { PhotoInput } from "@/components/intake/photo-input";
import { Recorder } from "@/components/intake/recorder";
import { Steps } from "@/components/intake/steps";
import {
  LANG_OPTIONS,
  langAttr,
  type Buyer,
  type ExtractResponse,
  type Source,
  type TranscribeResponse,
} from "@/components/intake/types";
import { api } from "@/lib/client";

type Mode = "speak" | "photo" | "type";
type Busy = null | "transcribe" | "extract" | "photo" | "send";

export default function NewInvoicePage() {
  const router = useRouter();
  const { business, today } = useShell();
  const langId = useId();
  const providerId = useId();
  const typedId = useId();
  const transcriptId = useId();

  const [mode, setMode] = useState<Mode>("speak");
  const [language, setLanguage] = useState<string>("");
  const [provider, setProvider] = useState<"sarvam" | "gnani">("sarvam");
  const [busy, setBusy] = useState<Busy>(null);
  const [typed, setTyped] = useState("");
  const [heard, setHeard] = useState<TranscribeResponse | null>(null);
  const [source, setSource] = useState<Source | null>(null);
  const [result, setResult] = useState<ExtractResponse | null>(null);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [buyers, setBuyers] = useState<Buyer[] | null>(null);

  useEffect(() => {
    api<{ buyers: Buyer[] }>("/api/buyers")
      .then((r) => setBuyers(r.buyers))
      .catch(() => setBuyers([]));
  }, []);

  const transcribe = async (audio: Blob) => {
    setBusy("transcribe");
    setExtractError(null);
    try {
      const form = new FormData();
      const ext = audio.type.includes("ogg") ? "ogg" : audio.type.includes("mp4") ? "m4a" : "webm";
      form.append("audio", audio, `voice-note.${ext}`);
      if (language) form.append("language", language);
      form.append("provider", provider);
      const r = await api<TranscribeResponse>("/api/intake/transcribe", { form });
      if (!r.transcript?.trim()) {
        toast.error("Nothing was heard in that recording. Try again a little closer to the microphone.");
        return;
      }
      setHeard(r);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const extract = async (text: string, kind: Source["kind"], lang: string | null) => {
    setBusy("extract");
    setExtractError(null);
    try {
      const r = await api<ExtractResponse>("/api/intake/extract", { body: { transcript: text, language: lang || undefined } });
      setSource({ kind, transcript: text, language: lang });
      setResult(r);
    } catch (e) {
      setSource({ kind, transcript: text, language: lang });
      setExtractError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const readPhoto = async (image: File, note: string) => {
    setBusy("photo");
    setExtractError(null);
    try {
      const form = new FormData();
      form.append("image", image);
      if (note.trim()) form.append("note", note.trim());
      const r = await api<ExtractResponse>("/api/intake/photo", { form });
      setSource({ kind: "photo", transcript: note.trim() || null, language: null });
      setResult(r);
    } catch (e) {
      setSource({ kind: "photo", transcript: note.trim() || null, language: null });
      setExtractError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const fillByHand = () => {
    setResult({
      draft: {
        buyer_id: null,
        new_buyer: null,
        items: [],
        gst_rate: business.gstin ? 5 : 0,
        subtotal: 0,
        gst_amount: 0,
        total: 0,
        acceptance_date: today,
        agreed_due_date: null,
        due_date: today,
        due_rule: "",
        doc_type: business.gstin ? "tax_invoice" : "bill_of_supply",
      },
      issues: [],
      clarifying_question: null,
      second_opinion: null,
    });
    setExtractError(null);
  };

  const startOver = () => {
    setResult(null);
    setSource(null);
    setHeard(null);
    setExtractError(null);
  };

  const send = async (p: CreatePayload) => {
    setBusy("send");
    try {
      const r = await api<{ invoice: { id: string; number: string } }>("/api/invoices", {
        body: {
          ...p,
          source: source?.kind === "voice" ? "voice" : "manual",
          transcript: source?.transcript ?? null,
          language: source?.language ?? null,
        },
      });
      toast.success("Invoice created and sent", { description: `${r.invoice.number} is on its way to the buyer.` });
      router.push(`/app/invoices/${r.invoice.id}`);
    } catch (e) {
      toast.error((e as Error).message);
      setBusy(null);
    }
  };

  const step = busy === "send" ? 2 : result ? 1 : 0;

  return (
    <div className="mx-auto max-w-[920px]">
      <div className="flex flex-col gap-4 border-b border-border pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-[28px] leading-[1.1] font-medium tracking-[-0.04em] text-ink md:text-[34px]">New invoice</h1>
          <p className="mt-2 max-w-[34rem] text-[15px] leading-[1.6] text-ink-soft">
            Tell Bakaya about the sale. It fills in the invoice, and you check it before anything goes to the buyer.
          </p>
        </div>
        <Steps current={step} />
      </div>

      {!result ? (
        <section className="mt-8" aria-label="Describe the sale">
          <Tabs value={mode} onValueChange={(v) => setMode(v as Mode)} className="gap-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <TabsList variant="line" className="h-auto gap-5 p-0">
                <TabsTrigger value="speak" className="h-10 flex-none px-0 text-[15px]">Speak</TabsTrigger>
                <TabsTrigger value="photo" className="h-10 flex-none px-0 text-[15px]">Photo of a bill</TabsTrigger>
                <TabsTrigger value="type" className="h-10 flex-none px-0 text-[15px]">Type it</TabsTrigger>
              </TabsList>
              {mode !== "photo" && (
                <div className="flex flex-wrap items-end gap-3">
                  <div>
                    <FieldLabel htmlFor={langId}>Language</FieldLabel>
                    <NativeSelect id={langId} value={language} onChange={(e) => setLanguage(e.target.value)} className="mt-1">
                      <option value="">Detect it for me</option>
                      {LANG_OPTIONS.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.name}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                  {mode === "speak" && (
                    <div>
                      <FieldLabel htmlFor={providerId}>Listen with</FieldLabel>
                      <NativeSelect
                        id={providerId}
                        value={provider}
                        onChange={(e) => setProvider(e.target.value as "sarvam" | "gnani")}
                        className="mt-1"
                      >
                        <option value="sarvam">Sarvam</option>
                        <option value="gnani">Gnani</option>
                      </NativeSelect>
                    </div>
                  )}
                </div>
              )}
            </div>
            {mode === "speak" && provider === "gnani" && language === "od-IN" && (
              <p className="-mt-2 text-[13px] text-ink-soft">Gnani does not list Odia. Choose Sarvam for an Odia voice note.</p>
            )}

            <div className="rounded-2xl border border-border bg-surface p-5 md:p-6">
              <TabsContent value="speak">
                {heard ? (
                  <div className="flex flex-col gap-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <label htmlFor={transcriptId} className="text-[14px] font-medium text-ink">
                        What Bakaya heard
                      </label>
                      <span className="text-[12px] text-ink-soft">
                        {LANG_OPTIONS.find((l) => l.code === heard.language)?.name ?? heard.language ?? "Language not detected"}
                        {heard.confidence != null && ` · ${Math.round(heard.confidence * 100)}% sure`} · {heard.provider}
                      </span>
                    </div>
                    <textarea
                      id={transcriptId}
                      lang={langAttr(heard.language)}
                      value={heard.transcript}
                      onChange={(e) => setHeard({ ...heard, transcript: e.target.value })}
                      rows={4}
                      className="w-full resize-none rounded-xl border border-border bg-surface px-3 py-2.5 text-[15px] leading-[1.6] text-ink outline-none focus:border-carbon focus-visible:outline-none"
                    />
                    <p className="text-[13px] text-ink-soft">Fix any word it got wrong before Bakaya reads the invoice from it.</p>
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        disabled={busy === "extract" || heard.transcript.trim().length < 3}
                        onClick={() => extract(heard.transcript.trim(), "voice", heard.language ?? (language || null))}
                        className="inline-flex h-10 items-center rounded-full bg-ink px-5 text-[14px] font-medium text-white transition-[background-color,transform] hover:bg-khata-deep active:scale-[0.97] disabled:opacity-50"
                      >
                        {busy === "extract" ? "Reading the invoice…" : "Read the invoice from this"}
                      </button>
                      <button
                        type="button"
                        disabled={!!busy}
                        onClick={() => setHeard(null)}
                        className="h-10 rounded-full px-4 text-[14px] text-ink-soft transition-colors hover:text-ink disabled:opacity-50"
                      >
                        Record again
                      </button>
                    </div>
                  </div>
                ) : (
                  <Recorder onRecorded={transcribe} busy={busy === "transcribe"} onUseTyping={() => setMode("type")} />
                )}
              </TabsContent>

              <TabsContent value="photo">
                <PhotoInput onSubmit={readPhoto} busy={busy === "photo"} />
              </TabsContent>

              <TabsContent value="type">
                <div className="flex flex-col gap-4">
                  <label htmlFor={typedId} className="text-[14px] font-medium text-ink">
                    Write the sale the way you would say it
                  </label>
                  <textarea
                    id={typedId}
                    lang={langAttr(language || null)}
                    value={typed}
                    onChange={(e) => setTyped(e.target.value)}
                    rows={4}
                    maxLength={4000}
                    placeholder="Sold 40 Bomkai silk sarees to Puri Saree Emporium at 6400 each, GST 5 percent, payment in 30 days"
                    className="w-full resize-none rounded-xl border border-border bg-surface px-3 py-2.5 text-[15px] leading-[1.6] text-ink outline-none placeholder:text-ink-soft/50 focus:border-carbon focus-visible:outline-none"
                  />
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={busy === "extract" || typed.trim().length < 3}
                      onClick={() => extract(typed.trim(), "typed", language || null)}
                      className="inline-flex h-10 items-center rounded-full bg-ink px-5 text-[14px] font-medium text-white transition-[background-color,transform] hover:bg-khata-deep active:scale-[0.97] disabled:opacity-50"
                    >
                      {busy === "extract" ? "Reading the invoice…" : "Read the invoice from this"}
                    </button>
                    <button
                      type="button"
                      onClick={fillByHand}
                      disabled={!!busy}
                      className="h-10 rounded-full px-4 text-[14px] text-ink-soft transition-colors hover:text-ink disabled:opacity-50"
                    >
                      Fill the invoice by hand
                    </button>
                  </div>
                </div>
              </TabsContent>

              {extractError && (
                <div role="alert" className="mt-5 rounded-xl border border-danger/25 bg-danger/[0.05] px-4 py-3 text-[14px] leading-[1.55] text-ink">
                  <p>{extractError}</p>
                  {mode !== "type" && (
                    <button type="button" onClick={fillByHand} className="mt-2 font-medium text-carbon underline underline-offset-4">
                      Fill the invoice by hand
                    </button>
                  )}
                </div>
              )}
            </div>
          </Tabs>
        </section>
      ) : (
        <section className="mt-8 flex flex-col gap-6" aria-label="Check the invoice">
          <div className="flex flex-wrap items-start justify-between gap-3 text-[14px]">
            <div className="min-w-0 max-w-[40rem]">
              <p className="text-ink-soft">
                {source?.kind === "voice" && "From your voice note"}
                {source?.kind === "photo" && "From the photo of your bill"}
                {source?.kind === "typed" && "From what you typed"}
                {!source && "Filled by hand"}
              </p>
              {source?.transcript && (
                <p lang={langAttr(source.language)} className="mt-1 line-clamp-2 text-[15px] leading-snug text-ink">
                  {source.transcript}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={startOver}
              disabled={busy === "send"}
              className="h-9 rounded-full border border-border bg-surface px-4 text-[14px] text-ink transition-colors hover:border-ink/25 disabled:opacity-50"
            >
              Start over
            </button>
          </div>

          {buyers ? (
            <DraftForm
              draft={result.draft}
              issues={result.issues}
              question={result.clarifying_question}
              secondOpinion={result.second_opinion}
              buyers={buyers}
              business={business}
              busy={busy === "send"}
              onSubmit={send}
            />
          ) : (
            <div className="h-96 animate-pulse rounded-2xl bg-paper-2" />
          )}
        </section>
      )}
    </div>
  );
}
