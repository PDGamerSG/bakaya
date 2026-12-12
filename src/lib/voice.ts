import "server-only";
import { q } from "./db";
import { id } from "./util";
import type { Lang } from "./templates";

/**
 * Speech in and out.
 * - Sarvam (default): saaras:v4 STT (auto language detect, Odia included), bulbul:v4-flash TTS.
 * - Gnani Vachana (sponsor, optional): prisma STT and timbre-v3.0 TTS for Hindi, Bengali, English.
 *   Gnani docs do not list Odia, so Odia always goes to Sarvam.
 */

export type VoiceProvider = "sarvam" | "gnani";

// Estimated list prices, used only for the cost-of-recovery panel. Override in env.
const SARVAM_STT_USD_PER_SEC = Number(process.env.SARVAM_STT_USD_PER_SEC ?? 0.0001);
const SARVAM_TTS_USD_PER_CHAR = Number(process.env.SARVAM_TTS_USD_PER_CHAR ?? 0.00002);
const GNANI_STT_USD_PER_SEC = Number(process.env.GNANI_STT_USD_PER_SEC ?? 0.0001);
const GNANI_TTS_USD_PER_CHAR = Number(process.env.GNANI_TTS_USD_PER_CHAR ?? 0.00002);

const SARVAM_SPEAKER: Partial<Record<Lang, string>> = {
  "hi-IN": process.env.SARVAM_SPEAKER_HI || "ritu_hi_customer",
  "en-IN": process.env.SARVAM_SPEAKER_EN || "simran_en_customer",
};

export function sarvamEnabled() {
  return Boolean(process.env.SARVAM_API_KEY);
}
export function gnaniEnabled() {
  return Boolean(process.env.GNANI_API_KEY);
}

type Ctx = { feature: string; businessId: string; invoiceId?: string | null };

async function record(ctx: Ctx, provider: string, model: string, cost: number, extra: { audio_seconds?: number; chars?: number }) {
  await q(
    `INSERT INTO ai_events (id,business_id,invoice_id,feature,provider,model,audio_seconds,chars,cost_usd,via_gateway)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'direct')`,
    [id("ai"), ctx.businessId, ctx.invoiceId ?? null, ctx.feature, provider, model, extra.audio_seconds ?? 0, extra.chars ?? 0, cost],
  );
}

export type SttResult = { transcript: string; language: string | null; confidence: number | null; provider: VoiceProvider };

export async function speechToText(
  ctx: Ctx,
  audio: Blob,
  opts: { language?: string | null; provider?: VoiceProvider; approxSeconds?: number } = {},
): Promise<SttResult> {
  const wantGnani = opts.provider === "gnani" && gnaniEnabled() && opts.language !== "od-IN";
  const secs = opts.approxSeconds ?? Math.min(30, Math.max(1, audio.size / 16000));
  if (wantGnani) {
    try {
      const form = new FormData();
      form.append("audio_file", audio, filenameFor(audio));
      form.append("model", "prisma-v3.0");
      form.append("language_code", opts.language || "indic-auto");
      form.append("format", "codemix");
      const res = await fetch("https://api.vachana.ai/stt/v3", {
        method: "POST",
        headers: { "X-API-Key-ID": process.env.GNANI_API_KEY! },
        body: form,
        signal: AbortSignal.timeout(30_000),
      });
      const json = (await res.json()) as { success?: boolean; transcript?: string; detected_language_code?: string };
      if (res.ok && json.transcript) {
        await record(ctx, "gnani", "prisma-v3.0", secs * GNANI_STT_USD_PER_SEC, { audio_seconds: secs });
        return { transcript: json.transcript, language: json.detected_language_code ?? opts.language ?? null, confidence: null, provider: "gnani" };
      }
      console.error("[gnani stt]", res.status, JSON.stringify(json).slice(0, 300));
    } catch (e) {
      console.error("[gnani stt]", e);
    }
  }
  if (!sarvamEnabled()) throw new Error("Speech-to-text is not configured (SARVAM_API_KEY missing).");
  const form = new FormData();
  form.append("file", audio, filenameFor(audio));
  form.append("model", "saaras:v4");
  form.append("mode", "transcribe");
  form.append("language_code", opts.language || "unknown");
  const res = await fetch("https://api.sarvam.ai/speech-to-text", {
    method: "POST",
    headers: { "api-subscription-key": process.env.SARVAM_API_KEY! },
    body: form,
    signal: AbortSignal.timeout(45_000),
  });
  const json = (await res.json()) as { transcript?: string; language_code?: string | null; language_probability?: number | null; message?: string; error?: unknown };
  if (!res.ok) throw new Error(`Sarvam STT ${res.status}: ${JSON.stringify(json).slice(0, 300)}`);
  await record(ctx, "sarvam", "saaras:v4", secs * SARVAM_STT_USD_PER_SEC, { audio_seconds: secs });
  return { transcript: json.transcript ?? "", language: json.language_code ?? opts.language ?? null, confidence: json.language_probability ?? null, provider: "sarvam" };
}

export type TtsResult = { audioBase64: string; mime: string; provider: VoiceProvider };

export async function textToSpeech(ctx: Ctx, text: string, lang: Lang, opts: { provider?: VoiceProvider } = {}): Promise<TtsResult | null> {
  const clean = text.slice(0, 1500);
  if (opts.provider === "gnani" && gnaniEnabled() && lang !== "od-IN") {
    try {
      const res = await fetch("https://api.vachana.ai/api/v1/tts/inference", {
        method: "POST",
        headers: { "X-API-Key-ID": process.env.GNANI_API_KEY!, "Content-Type": "application/json" },
        body: JSON.stringify({
          text: clean,
          voice: process.env.GNANI_VOICE || "Shivani",
          model: "timbre-v3.0",
          language: lang,
          audio_config: { sample_rate: 24000, container: "wav" },
        }),
        signal: AbortSignal.timeout(30_000),
      });
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        await record(ctx, "gnani", "timbre-v3.0", clean.length * GNANI_TTS_USD_PER_CHAR, { chars: clean.length });
        return { audioBase64: buf.toString("base64"), mime: res.headers.get("content-type") || "audio/wav", provider: "gnani" };
      }
      console.error("[gnani tts]", res.status, (await res.text()).slice(0, 300));
    } catch (e) {
      console.error("[gnani tts]", e);
    }
  }
  if (!sarvamEnabled()) return null;
  const attempt = async (speaker: string | undefined, langField: "language_code" | "target_language_code") =>
    fetch("https://api.sarvam.ai/text-to-speech", {
      method: "POST",
      headers: { "api-subscription-key": process.env.SARVAM_API_KEY!, "Content-Type": "application/json" },
      body: JSON.stringify({ text: clean, [langField]: lang, model: "bulbul:v4-flash", ...(speaker ? { speaker } : {}) }),
      signal: AbortSignal.timeout(45_000),
    });
  // Current docs use language_code; older API versions used target_language_code.
  let res = await attempt(SARVAM_SPEAKER[lang], "language_code");
  if (res.status === 400) res = await attempt(undefined, "language_code");
  if (res.status === 400) res = await attempt(undefined, "target_language_code");
  if (!res.ok) {
    console.error("[sarvam tts]", res.status, (await res.text()).slice(0, 300));
    return null;
  }
  const json = (await res.json()) as { audios?: string[] };
  const audio = json.audios?.[0];
  if (!audio) return null;
  await record(ctx, "sarvam", "bulbul:v4-flash", clean.length * SARVAM_TTS_USD_PER_CHAR, { chars: clean.length });
  return { audioBase64: audio, mime: "audio/wav", provider: "sarvam" };
}

function filenameFor(b: Blob): string {
  const t = b.type || "";
  if (t.includes("webm")) return "audio.webm";
  if (t.includes("ogg")) return "audio.ogg";
  if (t.includes("mp4") || t.includes("m4a")) return "audio.m4a";
  if (t.includes("mpeg") || t.includes("mp3")) return "audio.mp3";
  return "audio.wav";
}
