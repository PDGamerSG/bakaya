import { z } from "zod";

export function gnaniEnabled() {
  return Boolean(process.env.GNANI_API_KEY?.trim());
}

// Route handlers can be bundled separately. Share a short-lived denial across
// them without storing the credential or making probe requests at startup.
const state = globalThis as typeof globalThis & { gnaniCloneDeniedUntil?: number; gnaniLlmQuotaUntil?: number; gnaniTokens?: number; gnaniStamp?: number; gnaniDownUntil?: number };

/**
 * Seconds Gnani is skipped after an outage sign (network error, timeout, 5xx,
 * rejected key). Callers send that traffic to Sarvam meanwhile and try Gnani
 * again when it ends. GNANI_COOLDOWN_SECONDS overrides the default of 60.
 */
export function gnaniCooldownMs() {
  const raw = process.env.GNANI_COOLDOWN_SECONDS?.trim();
  const v = raw ? Number(raw) : 60;
  return (Number.isFinite(v) && v >= 0 ? v : 60) * 1000;
}

/** False while Gnani is in its outage cooldown. */
export function gnaniUp(nowMs = Date.now()) {
  return nowMs >= (state.gnaniDownUntil ?? 0);
}

/** When Gnani will be tried again, or null when it is not in cooldown. */
export function gnaniRetryAt(nowMs = Date.now()): string | null {
  return gnaniUp(nowMs) ? null : new Date(state.gnaniDownUntil!).toISOString();
}

function markGnaniDown() {
  state.gnaniDownUntil = Date.now() + gnaniCooldownMs();
}

/**
 * Gnani's default plan allows one request a second per key, with a burst of two.
 * GNANI_RATE_PER_SECOND overrides it for a bigger plan; 0 turns pacing off.
 */
export function gnaniRate() {
  const v = Number(process.env.GNANI_RATE_PER_SECOND ?? 1);
  return { perSecond: Number.isFinite(v) && v >= 0 ? v : 1, burst: 2 };
}

/** Waits for a free request slot (token bucket), so we stay under Gnani's rate instead of collecting 429s. */
export async function takeGnaniSlot(now: () => number = Date.now, sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))) {
  const GNANI_RATE = gnaniRate();
  if (GNANI_RATE.perSecond === 0) return;
  for (;;) {
    const t = now();
    const tokens = Math.min(GNANI_RATE.burst, (state.gnaniTokens ?? GNANI_RATE.burst) + ((t - (state.gnaniStamp ?? t)) / 1000) * GNANI_RATE.perSecond);
    state.gnaniStamp = t;
    if (tokens >= 1) {
      state.gnaniTokens = tokens - 1;
      return;
    }
    state.gnaniTokens = tokens;
    await sleep(Math.ceil(((1 - tokens) / GNANI_RATE.perSecond) * 1000));
  }
}

/** Next midnight in India (UTC+5:30), when Gnani's daily token quota resets. */
export function nextMidnightIst(nowMs: number): number {
  const IST = 330 * 60_000;
  const local = new Date(nowMs + IST);
  return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 1) - IST;
}

/** False once the day's LLM token quota is spent, until it resets, so callers go straight to their fallback. */
export function gnaniLlmQuotaOk(nowMs = Date.now()) {
  return nowMs >= (state.gnaniLlmQuotaUntil ?? 0);
}

export class GnaniQuotaError extends Error {
  constructor() {
    super("Gnani's daily token quota is used up until midnight IST.");
  }
}

export function cloneEnabled() {
  return gnaniEnabled() && Date.now() >= (state.gnaniCloneDeniedUntil ?? 0);
}

export class CloneAccessError extends Error {
  constructor() {
    super("Voice cloning is not enabled for this Gnani key.");
  }
}

export async function gnaniPost(path: string, body: FormData | object, timeout = 30_000) {
  const key = process.env.GNANI_API_KEY?.trim();
  if (!key) throw new Error("Gnani is not configured");
  const headers = new Headers({ "X-API-Key-ID": key });
  if (!(body instanceof FormData)) headers.set("Content-Type", "application/json");
  const llm = path === "/v1/chat/completions";
  if (llm && !gnaniLlmQuotaOk()) throw new GnaniQuotaError();
  let res: Response | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    await takeGnaniSlot();
    try {
      res = await fetch(`https://api.vachana.ai${path}`, {
        method: "POST", headers, body: body instanceof FormData ? body : JSON.stringify(body),
        signal: AbortSignal.timeout(timeout), redirect: "error", cache: "no-store",
      });
    } catch (err) {
      // Unreachable or too slow: skip Gnani for a while instead of making every request wait.
      markGnaniDown();
      throw err;
    }
    if (res.status !== 429) break;
    // 429 bodies are short JSON error objects with no request data in them.
    const info = (await res.clone().json().catch(() => null)) as { error?: { code?: string }; detail?: { error_code?: string } } | null;
    if (info?.error?.code === "daily_token_quota_exceeded") {
      if (llm) state.gnaniLlmQuotaUntil = nextMidnightIst(Date.now());
      throw new GnaniQuotaError();
    }
    const wait = Math.min(3, Number(res.headers.get("retry-after")) || 1);
    if (attempt === 0) await new Promise((r) => setTimeout(r, wait * 1000));
  }
  res = res as Response;
  // Never include upstream bodies (which can contain voice data) in logs or errors.
  const cloning = path.endsWith("/voice-clone/embeddings") || "speaker_embedding" in body;
  if (cloning && (res.status === 401 || res.status === 403)) {
    state.gnaniCloneDeniedUntil = Date.now() + 5 * 60_000;
    throw new CloneAccessError();
  }
  if (res.status >= 500 || res.status === 401 || res.status === 403) markGnaniDown();
  if (!res.ok) throw new Error(`Gnani returned HTTP ${res.status}`);
  return res;
}

export const voices = {
  "hi-IN": "Shivani", "en-IN": "Sunaina", "bn-IN": "Sohini", "gu-IN": "Rekha",
  "kn-IN": "Shruthi", "ml-IN": "Rajni", "mr-IN": "Chetana", "pa-IN": "Neelam",
  "ta-IN": "Kalpana", "te-IN": "Lakshmi",
} as const;

export function supportsSpeech(language: string): language is keyof typeof voices {
  return Object.hasOwn(voices, language);
}

const embeddingSchema = z.looseObject({
  embedding: z.string().min(1),
  shape: z.tuple([z.literal(1), z.literal(768)]),
  dtype: z.literal("torch.bfloat16"),
});
export type Embedding = z.infer<typeof embeddingSchema>;

export async function createEmbedding(audio: Blob): Promise<Embedding> {
  const form = new FormData();
  form.append("audio_file", audio, "consent.wav");
  const res = await gnaniPost("/api/v1/tts/voice-clone/embeddings", form);
  const json = await res.json();
  return embeddingSchema.parse(json.data?.voice_clone_embedding);
}
