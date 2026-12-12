"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Play, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Recorder } from "@/components/intake/recorder";
import { api } from "@/lib/client";
import { consentSeconds, recordingWav } from "@/lib/recording";
import { LANGS, type Lang } from "@/lib/templates";
import { consentSentence, previewReminder } from "@/lib/voice-consent";

type Settings = { configured: boolean; enabled: boolean; shared: boolean; exists: boolean; odia_stt: boolean; owner: string; language: Lang };
const primary = "inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-ink px-4 text-[13px] font-medium text-white hover:bg-khata-deep disabled:opacity-50";
const secondary = "inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-border px-4 text-[13px] font-medium text-ink disabled:opacity-50";

export function YourVoice() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [clip, setClip] = useState<{ wav: Blob; seconds: number } | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    api<Settings>("/api/settings/voice").then(setSettings).catch(() => setError("Could not load voice settings."));
    return () => audio.current?.pause();
  }, []);

  const disabled = !settings?.enabled || settings.shared;
  const language = settings?.language ?? "en-IN";
  const needsSarvam = language === "od-IN" && !settings?.odia_stt;

  const prepare = async (blob: Blob) => {
    setBusy(true);
    try {
      const wav = await recordingWav(blob);
      const seconds = consentSeconds(await wav.arrayBuffer());
      if (!seconds) return toast.error("Please read the full sentence for 5 to 30 seconds.");
      setClip({ wav, seconds });
    } catch {
      toast.error("Could not read the recording. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const act = async (action: "save" | "delete" | "play") => {
    if (!settings) return;
    setBusy(true);
    audio.current?.pause();
    try {
      if (action === "play") {
        const lang = language === "od-IN" ? "en-IN" : language;
        const out = await api<{ audioBase64: string; mime: string; cloned: boolean }>("/api/tts", {
          body: { language: lang, text: previewReminder[lang], use_clone: true },
        });
        if (!out.cloned) return toast.info("Your cloned voice is unavailable. Please try again later.");
        audio.current = new Audio(`data:${out.mime};base64,${out.audioBase64}`);
        await audio.current.play();
      } else if (action === "delete") {
        await api("/api/settings/voice", { method: "DELETE" });
        audio.current = null;
        setSettings({ ...settings, exists: false });
        toast.success("Your saved voice has been deleted.");
      } else if (clip) {
        const form = new FormData();
        form.append("audio_file", clip.wav, "consent.wav");
        form.append("language", language);
        await api("/api/settings/voice", { form });
        setSettings({ ...settings, exists: true });
        setClip(null);
        toast.success("Your voice is ready.");
      }
    } catch (e) {
      if ((e as { status?: number }).status === 403) {
        setSettings({ ...settings, enabled: false });
        setClip(null);
      }
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="voice-h" className="rounded-[20px] border border-border bg-surface p-5 md:p-6">
      <h2 id="voice-h" className="text-[18px] font-medium tracking-[-0.025em] text-ink">Your voice</h2>
      <p className="mt-1 text-[14px] text-ink-soft">
        {!settings ? error || "Loading voice settings…" : !settings.configured ? "Gnani voice cloning is not configured."
          : !settings.enabled ? "Voice cloning is not enabled for this Gnani key."
          : settings.shared ? "Open a private demo to save your voice. This account is shared."
          : "Use your voice for payment reminders and automated calls in Hindi, Bengali and English. Odia uses the standard voice."}
      </p>
      {settings?.exists ? (
        <div className="mt-4 flex flex-wrap gap-3">
          <button className={primary} disabled={busy || disabled} onClick={() => act("play")}><Play size={15} /> Hear a reminder in my voice</button>
          <button className={secondary} disabled={busy} onClick={() => act("delete")}><Trash2 size={15} /> Delete my voice</button>
        </div>
      ) : disabled || !settings ? (
        <button disabled className={primary + " mt-4"}><Mic size={15} /> Record my voice</button>
      ) : (
        <div className="mt-4 grid items-center gap-4 md:grid-cols-[1fr_16rem]">
          <div>
            <label className="flex items-center gap-3 text-[13px] text-ink-soft">
              Read aloud in
              <select className="rounded-xl border border-border bg-paper px-3 py-2 text-ink" value={language} disabled={busy || !!clip}
                onChange={(e) => setSettings({ ...settings, language: e.target.value as Lang })}>
                {LANGS.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
              </select>
            </label>
            <blockquote lang={language === "od-IN" ? "or" : language} className="my-3 rounded-xl bg-paper-2 p-4 text-[16px] leading-relaxed text-ink">
              {consentSentence(settings.owner, language)}
            </blockquote>
            <p className="text-[13px] leading-relaxed text-ink-soft">
              Only record your own voice. Saving sends the recording to Gnani{language === "od-IN" ? " and Sarvam" : " (or Sarvam for backup transcription)"}. Bakaya keeps the consent details and a voice profile, never the recording.
            </p>
          </div>
          {needsSarvam ? <p className="text-sm text-ink-soft">Odia consent needs Sarvam. Choose another language to record.</p> : clip ? (
            <div className="flex flex-col gap-3 text-center">
              <p className="text-sm text-ink-soft">{clip.seconds.toFixed(1)} seconds recorded</p>
              <button className={primary} disabled={busy} onClick={() => act("save")}>{busy ? "Saving…" : "Agree and save my voice"}</button>
              <button className={secondary} disabled={busy} onClick={() => setClip(null)}>Discard and record again</button>
            </div>
          ) : <Recorder key={language} consent busy={busy} onRecorded={prepare} />}
        </div>
      )}
    </section>
  );
}
