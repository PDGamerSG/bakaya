import { cloneEnabled, gnaniEnabled, gnaniPost, gnaniUp, supportsSpeech, voices, type Embedding } from "./gnani";

export type VoiceProvider = "sarvam" | "gnani";
export type SttResult = { transcript: string; language: string | null; confidence: number | null; provider: VoiceProvider };
export type TtsResult = { audioBase64: string; mime: string; provider: VoiceProvider; cloned: boolean };

export function sarvamEnabled() {
  return Boolean(process.env.SARVAM_API_KEY?.trim());
}

/**
 * Gnani first when it is configured and can handle the language. While Gnani is
 * in an outage cooldown, Sarvam takes the request directly; Gnani is still tried
 * when Sarvam is not configured, since there is nothing else to use.
 */
export function preferGnani(provider?: VoiceProvider, language?: string | null) {
  return provider !== "sarvam" && gnaniEnabled() && (gnaniUp() || !sarvamEnabled()) &&
    (!language || language === "unknown" || language === "indic-auto" || supportsSpeech(language));
}

export function keyterms(terms: string[]) {
  return [...new Set(terms.map((t) => t.trim()).filter((t) => t && t.length <= 100 && !/<\||\|>/.test(t)))].slice(0, 200);
}

export async function transcribe(audio: Blob, language?: string | null, provider?: VoiceProvider, terms: string[] = []): Promise<SttResult> {
  const lang = language === "unknown" || language === "indic-auto" ? null : language;
  if (preferGnani(provider, lang) && !audio.type.includes("webm")) {
    try {
      const form = new FormData();
      form.append("audio_file", audio, filenameFor(audio));
      form.append("model", "prisma-v3.0");
      form.append("language_code", lang || "indic-auto");
      form.append("format", "transcribe");
      const hints = keyterms(terms);
      if (hints.length) form.append("keyterms", JSON.stringify(hints));
      const res = await gnaniPost("/stt/v3", form);
      const data = await res.json();
      if (data.success !== false && !data.truncated && typeof data.transcript === "string") {
        return { transcript: data.transcript, language: data.detected_language_code ?? lang ?? null, confidence: null, provider: "gnani" };
      }
    } catch { /* Try Sarvam below. */ }
  }
  if (!sarvamEnabled()) throw new Error("Speech recognition is unavailable. Please type instead.");
  const form = new FormData();
  form.append("file", audio, filenameFor(audio));
  form.append("model", "saaras:v4");
  form.append("mode", "transcribe");
  form.append("language_code", lang || "unknown");
  const res = await fetch("https://api.sarvam.ai/speech-to-text", {
    method: "POST", headers: { "api-subscription-key": process.env.SARVAM_API_KEY!.trim() },
    body: form, signal: AbortSignal.timeout(45_000),
  });
  if (!res.ok) throw new Error("Speech recognition failed");
  const json = await res.json();
  return { transcript: json.transcript ?? "", language: json.language_code ?? lang ?? null, confidence: json.language_probability ?? null, provider: "sarvam" };
}

export type SpeechOptions = { provider?: VoiceProvider; embedding?: Embedding; cloneText?: string; output?: "browser" | "phone" };

export async function synthesize(text: string, lang: string, opts: SpeechOptions = {}): Promise<TtsResult | null> {
  if (preferGnani(opts.provider, lang) && supportsSpeech(lang)) {
    // Bakaya's simulated calls use HTMLAudioElement, just like reminder playback.
    const audio_config = opts.output === "phone"
      ? { sample_rate: 8000, container: "mulaw" }
      : { sample_rate: 24000, container: "wav" };
    const standard = { text, model: "timbre-v3.0", voice: process.env.GNANI_VOICE || voices[lang], language: lang, audio_config };
    const requests = opts.embedding && cloneEnabled() ? [
      { text: opts.cloneText ?? text, model: "vachana-vc-v1", speaker_embedding: opts.embedding, audio_config },
      standard,
    ] : [standard];
    for (const request of requests) {
      try {
        const res = await gnaniPost("/api/v1/tts/inference", request);
        const buf = Buffer.from(await res.arrayBuffer());
        if (!buf.length || res.headers.get("content-type")?.includes("json")) continue;
        const wav = audio_config.container === "wav";
        if (wav && (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE")) continue;
        return { audioBase64: buf.toString("base64"), mime: wav ? "audio/wav" : "audio/basic", provider: "gnani", cloned: "speaker_embedding" in request };
      } catch { /* Try the next voice. */ }
    }
  }
  if (!sarvamEnabled()) return null;
  try {
    const speaker = lang === "hi-IN" ? process.env.SARVAM_SPEAKER_HI || "ritu_hi_customer"
      : lang === "en-IN" ? process.env.SARVAM_SPEAKER_EN || "simran_en_customer" : undefined;
    const attempt = (field: string, voice?: string) => fetch("https://api.sarvam.ai/text-to-speech", {
      method: "POST",
      headers: { "api-subscription-key": process.env.SARVAM_API_KEY!.trim(), "Content-Type": "application/json" },
      body: JSON.stringify({ text, [field]: lang, model: "bulbul:v4-flash", speaker: voice }),
      signal: AbortSignal.timeout(45_000),
    });
    let res = await attempt("language_code", speaker);
    if (res.status === 400 && speaker) res = await attempt("language_code");
    if (res.status === 400) res = await attempt("target_language_code");
    if (!res.ok) return null;
    const audio = (await res.json()).audios?.[0];
    return audio ? { audioBase64: audio, mime: "audio/wav", provider: "sarvam", cloned: false } : null;
  } catch {
    return null;
  }
}

function filenameFor(b: Blob): string {
  const t = b.type || "";
  if (t.includes("webm")) return "audio.webm";
  if (t.includes("ogg")) return "audio.ogg";
  if (t.includes("mp4") || t.includes("m4a")) return "audio.m4a";
  if (t.includes("mpeg") || t.includes("mp3")) return "audio.mp3";
  if (t.includes("flac")) return "audio.flac";
  if (t.includes("aac")) return "audio.aac";
  return "audio.wav";
}
