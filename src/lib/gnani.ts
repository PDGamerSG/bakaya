import { z } from "zod";

export function gnaniEnabled() {
  return Boolean(process.env.GNANI_API_KEY?.trim());
}

// Route handlers can be bundled separately. Share a short-lived denial across
// them without storing the credential or making probe requests at startup.
const state = globalThis as typeof globalThis & { gnaniCloneDeniedUntil?: number };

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
  const res = await fetch(`https://api.vachana.ai${path}`, {
    method: "POST", headers, body: body instanceof FormData ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(timeout), redirect: "error", cache: "no-store",
  });
  // Never include upstream bodies (which can contain voice data) in logs or errors.
  const cloning = path.endsWith("/voice-clone/embeddings") || "speaker_embedding" in body;
  if (cloning && (res.status === 401 || res.status === 403)) {
    state.gnaniCloneDeniedUntil = Date.now() + 5 * 60_000;
    throw new CloneAccessError();
  }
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
