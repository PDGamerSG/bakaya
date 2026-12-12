import "server-only";
import { one, q } from "./db";
import { id } from "./util";
import { cloneEnabled, type Embedding } from "./gnani";
import { preferGnani, synthesize, transcribe, type VoiceProvider } from "./speech";
import { HttpError } from "./repo";

export { gnaniEnabled } from "./gnani";
export { sarvamEnabled, type VoiceProvider } from "./speech";

// Estimated list prices, used only for the cost-of-recovery panel. Override in env.
const SARVAM_STT_USD_PER_SEC = Number(process.env.SARVAM_STT_USD_PER_SEC ?? 0.0001);
const SARVAM_TTS_USD_PER_CHAR = Number(process.env.SARVAM_TTS_USD_PER_CHAR ?? 0.00002);
const GNANI_STT_USD_PER_SEC = Number(process.env.GNANI_STT_USD_PER_SEC ?? 0.0001);
const GNANI_TTS_USD_PER_CHAR = Number(process.env.GNANI_TTS_USD_PER_CHAR ?? 0.00002);

type Ctx = { feature: string; businessId: string; invoiceId?: string | null };

async function record(ctx: Ctx, provider: string, model: string, cost: number, extra: { audio_seconds?: number; chars?: number }) {
  await q(
    `INSERT INTO ai_events (id,business_id,invoice_id,feature,provider,model,audio_seconds,chars,cost_usd,via_gateway)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'direct')`,
    [id("ai"), ctx.businessId, ctx.invoiceId ?? null, ctx.feature, provider, model, extra.audio_seconds ?? 0, extra.chars ?? 0, cost],
  );
}

async function businessTerms(businessId: string) {
  const [buyers, recent] = await Promise.all([
    q<{ name: string }>("SELECT name FROM buyers WHERE business_id = $1 ORDER BY created_at DESC LIMIT 100", [businessId]),
    q<{ items: { description: string }[] }>("SELECT items FROM invoices WHERE business_id = $1 ORDER BY created_at DESC LIMIT 50", [businessId]),
  ]);
  return [...buyers.map((b) => b.name), ...recent.flatMap((i) => i.items.map((item) => item.description))];
}

export async function speechToText(
  ctx: Ctx, audio: Blob,
  opts: { language?: string | null; provider?: VoiceProvider; approxSeconds?: number; terms?: string[] } = {},
) {
  const terms = opts.terms ?? (preferGnani(opts.provider, opts.language) ? await businessTerms(ctx.businessId) : []);
  const result = await transcribe(audio, opts.language, opts.provider, terms).catch(() => {
    throw new HttpError(503, "Speech recognition is unavailable for this recording. Please try again or type instead.");
  });
  const secs = opts.approxSeconds ?? Math.min(30, Math.max(1, audio.size / (audio.type === "audio/wav" ? 32000 : 16000)));
  const gnani = result.provider === "gnani";
  await record(ctx, result.provider, gnani ? "prisma-v3.0" : "saaras:v4", secs * (gnani ? GNANI_STT_USD_PER_SEC : SARVAM_STT_USD_PER_SEC), { audio_seconds: secs });
  return result;
}

export async function textToSpeech(
  ctx: Ctx, text: string, lang: string,
  opts: { provider?: VoiceProvider; useClone?: boolean; cloneText?: string } = {},
) {
  const embedding = opts.useClone && cloneEnabled() && preferGnani(opts.provider, lang)
    ? (await one<{ embedding: Embedding | null }>("SELECT voice_clone->'embedding' AS embedding FROM businesses WHERE id = $1", [ctx.businessId]))?.embedding
    : null;
  const clean = text.slice(0, 1500);
  const result = await synthesize(clean, lang, { provider: opts.provider, embedding: embedding ?? undefined, cloneText: opts.cloneText });
  if (result) {
    const gnani = result.provider === "gnani";
    const model = result.cloned ? "vachana-vc-v1" : gnani ? "timbre-v3.0" : "bulbul:v4-flash";
    const chars = (result.cloned && opts.cloneText ? opts.cloneText : clean).length;
    await record(ctx, result.provider, model, chars * (gnani ? GNANI_TTS_USD_PER_CHAR : SARVAM_TTS_USD_PER_CHAR), { chars });
  }
  return result;
}
