import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { evonJson } from "@/lib/evon";
import { cloneEnabled, createEmbedding, voices } from "@/lib/gnani";
import { consentSeconds, pcmWav } from "@/lib/recording";
import { AskBody, CallStartBody, TtsBody, VoiceForm } from "@/lib/schemas";
import { keyterms, synthesize, transcribe } from "@/lib/speech";
import { callOpening, LANGS, spokenDate } from "@/lib/templates";
import { consentSentence, isReminder, matchesConsent } from "@/lib/voice-consent";
import { acceptModelWording, languageInstruction, matchesScript, renderReminder } from "@/lib/wording-guard";

const post = vi.fn<typeof fetch>();
const audio = pcmWav(new Float32Array(16000 * 6));
const embedding = { embedding: "opaque", shape: [1, 768] as [1, 768], dtype: "torch.bfloat16" as const };
const wav = () => new Response(audio, { headers: { "Content-Type": "application/octet-stream" } });
const failed = () => new Response(null, { status: 503 });

beforeEach(() => {
  vi.stubGlobal("fetch", post.mockReset());
  vi.stubGlobal("gnaniCloneDeniedUntil", undefined);
  vi.stubGlobal("gnaniDownUntil", undefined);
  vi.stubEnv("GNANI_API_KEY", "test-key");
  vi.stubEnv("GNANI_VOICE", "");
  vi.stubEnv("GNANI_LLM", "");
  vi.stubEnv("GNANI_RATE_PER_SECOND", "0");
  vi.stubEnv("SARVAM_API_KEY", "backup");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function request(path: string, index = 0) {
  const [url, opts] = post.mock.calls[index];
  expect(url).toBe("https://api.vachana.ai" + path);
  expect(opts?.method).toBe("POST");
  const headers = new Headers(opts?.headers);
  expect(headers.get("X-API-Key-ID")).toBe("test-key");
  expect(headers.get("content-type")).toBe(opts?.body instanceof FormData ? null : "application/json");
  return opts!.body;
}

describe("Gnani speech", () => {
  it("leaves the provider automatic on all JSON paths", () => {
    expect(CallStartBody.parse({}).provider).toBeUndefined();
    expect(AskBody.parse({ question: "Hi" }).provider).toBeUndefined();
    expect(TtsBody.parse({ text: "Hello", language: "en-IN" }).provider).toBeUndefined();
  });

  it("sends Prisma keyterms, digit formatting and automatic language detection", async () => {
    post.mockResolvedValueOnce(Response.json({ success: true, transcript: "500", detected_language_code: "bn-IN" }));
    const result = await transcribe(audio, null, undefined, [" Puri Textiles ", "sarees", "sarees", "<|bad|>"]);
    expect(result).toMatchObject({ provider: "gnani", transcript: "500", language: "bn-IN" });
    const form = request("/stt/v3") as FormData;
    expect(Object.fromEntries(form)).toEqual({
      audio_file: expect.any(Blob), model: "prisma-v3.0", language_code: "indic-auto",
      format: "transcribe", keyterms: '["Puri Textiles","sarees"]',
    });
    expect(keyterms(Array.from({ length: 201 }, (_, i) => String(i)))).toHaveLength(200);
  });

  it("sends a known language and accepts a silent success", async () => {
    post.mockResolvedValueOnce(Response.json({ success: true, transcript: "" }));
    expect((await transcribe(audio, "hi-IN")).transcript).toBe("");
    expect((request("/stt/v3") as FormData).get("language_code")).toBe("hi-IN");
    expect(post).toHaveBeenCalledTimes(1);
  });

  it.each(Object.keys(voices))("uses a catalog voice and browser WAV for %s", async (language) => {
    post.mockResolvedValueOnce(wav());
    const input = TtsBody.parse({ text: "Hello", language });
    expect(await synthesize(input.text, input.language)).toMatchObject({ cloned: false, provider: "gnani", mime: "audio/wav" });
    expect(JSON.parse(request("/api/v1/tts/inference") as string)).toEqual({
      text: "Hello", model: "timbre-v3.0", language, voice: voices[language as keyof typeof voices],
      audio_config: { sample_rate: 24000, container: "wav" },
    });
  });

  it("falls back when the response contains headerless PCM instead of WAV", async () => {
    post.mockResolvedValueOnce(new Response(new Uint8Array(500))).mockResolvedValueOnce(Response.json({ audios: ["backup"] }));
    expect((await synthesize("Hello", "en-IN"))?.provider).toBe("sarvam");
  });

  it.each([true, false])("uses raw 8 kHz mu-law only for a phone line (clone %s)", async (cloned) => {
    post.mockResolvedValueOnce(new Response(new Uint8Array(100)));
    const out = await synthesize("Hello", "en-IN", { output: "phone", embedding: cloned ? embedding : undefined });
    expect(out).toMatchObject({ mime: "audio/basic", cloned });
    expect(JSON.parse(request("/api/v1/tts/inference") as string).audio_config).toEqual({ sample_rate: 8000, container: "mulaw" });
  });

  it.each([401, 403])("handles a %s on cloning independently of standard speech", async (status) => {
    vi.useFakeTimers();
    try {
      post.mockResolvedValueOnce(new Response(null, { status })).mockResolvedValueOnce(wav());
      await expect(createEmbedding(audio)).rejects.toThrow("Voice cloning is not enabled for this Gnani key.");
      expect(cloneEnabled()).toBe(false);
      expect(await synthesize("Hello", "en-IN", { embedding })).toMatchObject({ provider: "gnani", cloned: false });
      expect(post.mock.calls[1][1]?.body).not.toContain("opaque");
      vi.advanceTimersByTime(300001);
      expect(cloneEnabled()).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("sends only the audio file to create the reusable embedding", async () => {
    post.mockResolvedValueOnce(Response.json({ data: { voice_clone_embedding: embedding } }));
    expect(await createEmbedding(audio)).toEqual(embedding);
    const form = request("/api/v1/tts/voice-clone/embeddings") as FormData;
    expect([...form.keys()]).toEqual(["audio_file"]);
    expect((form.get("audio_file") as File).size).toBe(audio.size);
  });

  it("sends the whole embedding and omits language and voice for cloned speech", async () => {
    post.mockResolvedValueOnce(wav());
    expect((await synthesize("Hello", "en-IN", { embedding }))?.cloned).toBe(true);
    expect(JSON.parse(request("/api/v1/tts/inference") as string)).toEqual({
      text: "Hello", model: "vachana-vc-v1", speaker_embedding: embedding,
      audio_config: { sample_rate: 24000, container: "wav" },
    });
  });

  it("falls back from cloning to the configured Timbre voice without a false disclosure", async () => {
    vi.stubEnv("GNANI_VOICE", "Arko");
    post.mockResolvedValueOnce(failed()).mockResolvedValueOnce(wav());
    expect((await synthesize("Standard", "hi-IN", { embedding, cloneText: "Cloned" }))?.cloned).toBe(false);
    expect(JSON.parse(request("/api/v1/tts/inference") as string).text).toBe("Cloned");
    expect(JSON.parse(request("/api/v1/tts/inference", 1) as string)).toMatchObject({ text: "Standard", voice: "Arko" });
  });

  it("routes Odia directly to Sarvam even with an explicit Gnani request and a clone", async () => {
    post.mockResolvedValueOnce(Response.json({ transcript: "Odia" })).mockResolvedValueOnce(Response.json({ audios: ["abc"] }));
    expect((await transcribe(audio, "od-IN", "gnani")).provider).toBe("sarvam");
    expect((await synthesize("Hello", "od-IN", { provider: "gnani", embedding }))?.provider).toBe("sarvam");
    expect(post.mock.calls.map(([url]) => url)).toEqual(["https://api.sarvam.ai/speech-to-text", "https://api.sarvam.ai/text-to-speech"]);
    expect(post.mock.calls[1][1]?.body).not.toContain("opaque");
  });

  it("uses Sarvam on network and API failures", async () => {
    post.mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce(Response.json({ transcript: "500", language_code: "hi-IN" }));
    expect(await transcribe(audio)).toMatchObject({ provider: "sarvam", language: "hi-IN" });
    vi.stubGlobal("gnaniDownUntil", undefined);
    post.mockResolvedValueOnce(failed()).mockResolvedValueOnce(Response.json({ audios: ["backup"] }));
    expect(await synthesize("Hello", "en-IN")).toMatchObject({ audioBase64: "backup", provider: "sarvam" });
  });

  it("can explicitly choose Sarvam and works without a Gnani key", async () => {
    post.mockResolvedValueOnce(Response.json({ transcript: "Hello" })).mockResolvedValueOnce(Response.json({ audios: ["abc"] }));
    expect((await transcribe(audio, "hi-IN", "sarvam")).provider).toBe("sarvam");
    vi.stubEnv("GNANI_API_KEY", "");
    expect((await synthesize("Hello", "hi-IN"))?.provider).toBe("sarvam");
    expect(post).toHaveBeenCalledTimes(2);
  });
});

describe("Evon", () => {
  const completion = (content: string) => Response.json({
    choices: [{ message: { content } }], usage: { prompt_tokens: 20, completion_tokens: 5 },
  });
  const opts = { system: "Write in Odia", user: "Hello", schema: z.object({ message: z.string() }) };
  const ctx = { record: vi.fn(async () => {}) };
  beforeEach(() => { ctx.record.mockClear(); });

  it("validates fast JSON and records usage with the configured token price", async () => {
    vi.stubEnv("GNANI_LLM_USD_PER_1K_TOKENS", "0.04");
    post.mockResolvedValueOnce(completion('{"message":"ନମସ୍କାର"}'));
    expect(await evonJson({ ...opts, ctx })).toEqual({ message: "ନମସ୍କାର" });
    expect(JSON.parse(request("/v1/chat/completions") as string)).toEqual({
      model: "evon-v3.5", reasoning_effort: "none", response_format: { type: "json_object" }, max_tokens: 2000, temperature: 0,
      messages: [{ role: "system", content: expect.stringMatching(/Write in Odia.*\n.*JSON/) }, { role: "user", content: "Hello" }],
    });
    expect(ctx.record).toHaveBeenCalledWith({ provider: "gnani", model: "evon-v3.5", input: 20, output: 5, cost: 0.001 });
  });

  it.each(["bad JSON", '{"message":5}'])("repairs %s once and counts both responses", async (raw) => {
    post.mockResolvedValueOnce(completion(raw)).mockResolvedValueOnce(completion('{"message":"ok"}'));
    expect(await evonJson({ ...opts, ctx })).toEqual({ message: "ok" });
    const repair = JSON.parse(request("/v1/chat/completions", 1) as string);
    expect(repair.messages[2]).toEqual({ role: "assistant", content: raw });
    expect(repair.messages[3].content).toMatch(/repair/i);
    expect(ctx.record).toHaveBeenCalledTimes(2);
  });

  it("returns null after one failed repair so rules can take over", async () => {
    post.mockResolvedValueOnce(completion("{}")).mockResolvedValueOnce(completion('{"message":1}'));
    expect(await evonJson({ ...opts, ctx })).toBeNull();
    expect(post).toHaveBeenCalledTimes(2);
  });

  it("bypasses Evon when disabled and falls back on HTTP errors", async () => {
    vi.stubEnv("GNANI_LLM", "off");
    expect(await evonJson({ ...opts, ctx })).toBeNull();
    expect(post).not.toHaveBeenCalled();
    vi.stubEnv("GNANI_LLM", "");
    post.mockResolvedValueOnce(failed());
    expect(await evonJson({ ...opts, ctx })).toBeNull();
    expect(post).toHaveBeenCalledTimes(1);
  });

  const vars = { buyer: "Asha", supplier: "Puri", amount: "1,500", number: "INV-7", due: "2026-12-15", link: "https://example.com/pay" };
  const english = "Please pay ₹{AMOUNT} for {INVOICE} by {DUE}. {LINK}";
  it.each([
    ["od-IN", "ନମସ୍କାର", "नमस्ते", "Odia"],
    ["hi-IN", "नमस्ते", "নমস্কার", "Devanagari"],
    ["bn-IN", "নমস্কার", "ନମସ୍କାର", "Bengali"],
  ] as const)("checks the %s script before filling ledger values", async (lang, right, wrong, script) => {
    const schema = z.object({ message: z.string(), english: z.string() });
    const system = languageInstruction(lang, "message");
    const fields = " ₹{AMOUNT} {INVOICE} {DUE} {LINK}";
    post.mockResolvedValueOnce(completion(JSON.stringify({ message: wrong + fields, english })));
    const draft = await evonJson({ schema, system, user: "Write a reminder", ctx, wording: true });
    const payload = JSON.parse(request("/v1/chat/completions") as string);
    expect(payload.messages[0].role).toBe("system");
    expect(payload.messages[0].content).toContain(script);
    expect(matchesScript(right + wrong, lang)).toBe(false);
    expect(matchesScript("Please pay" + fields, lang)).toBe(false);
    const fallback = renderReminder(null, "invoice_sent", lang, vars);
    expect(renderReminder(draft, "invoice_sent", lang, vars)).toEqual(fallback);
    expect(matchesScript(fallback.body, lang)).toBe(true);
    expect(renderReminder({ message: right + fields, english: english + " ₹1" }, "invoice_sent", lang, vars)).toEqual(fallback);
    const accepted = renderReminder({ message: right + fields, english }, "invoice_sent", lang, vars);
    expect(accepted.body).toBe(right + ` ₹1,500 INV-7 ${spokenDate("2026-12-15", lang)} https://example.com/pay`);
    expect(accepted.english).toContain("₹1,500");
  });

  it("uses code for the statutory interest notice in both versions", () => {
    const draft = { message: "ନମସ୍କାର ₹{AMOUNT} {INVOICE} {DUE} {LINK} {INTEREST}", english: english + " {INTEREST}" };
    const out = renderReminder(draft, "firm_reminder", "od-IN", { ...vars, interest: "125" });
    expect(out.body).toContain("MSMED Act ଧାରା 15–16");
    expect(out.english).toContain("Under the MSMED Act (s.15–16)");
    expect(out.body).toContain("₹125");
    expect(out.english).toContain("₹125");
  });

  it.each(["₹1", "₹୫୦୦", "৫ টাকা", "https://bad.test", "evil.in/pay", "2/3", "tomorrow"])("rejects Evon wording containing %s", async (extra) => {
    const required = ["{AMOUNT}", "{LINK}", "{INVOICE}", "{DUE}"];
    post.mockResolvedValueOnce(completion(JSON.stringify({ message: required.join(" ") + " " + extra })));
    const out = await evonJson({ ...opts, ctx });
    expect(acceptModelWording(out!.message, required).ok).toBe(false);
  });
});

describe("owner consent", () => {
  it.each(LANGS)("checks the complete named sentence in $name", ({ code }) => {
    const sentence = consentSentence("Asha", code);
    expect(matchesConsent(sentence.replaceAll(",", ""), sentence)).toBe(true);
    expect(matchesConsent(sentence.replace("Asha", "Anita"), sentence)).toBe(false);
    expect(matchesConsent(sentence.slice(0, 10), sentence)).toBe(false);
    expect(matchesConsent("No " + sentence, sentence)).toBe(false);
  });

  it("rejects negation, arbitrary languages and unrelated messages", () => {
    const sentence = consentSentence("Asha", "en-IN");
    expect(matchesConsent(sentence.replace("agree", "do not agree"), sentence)).toBe(false);
    expect(VoiceForm.safeParse({ language: "other" }).success).toBe(false);
    expect(isReminder("auto_reply")).toBe(false);
    expect(isReminder("firm_reminder")).toBe(true);
  });

  it.each([4.99, 5, 30, 30.01])("measures %s seconds from actual samples", async (seconds) => {
    const clip = pcmWav(new Float32Array(Math.round(seconds * 16000)));
    expect(consentSeconds(await clip.arrayBuffer())).toBe(seconds < 5 || seconds > 30 ? null : seconds);
  });

  it("rejects truncated, malformed and falsely labelled recordings", async () => {
    const data = await audio.arrayBuffer();
    expect(consentSeconds(data.slice(0, -12))).toBeNull();
    new DataView(data).setUint32(24, 8000, true);
    expect(consentSeconds(data)).toBeNull();
    expect(consentSeconds(new ArrayBuffer(100))).toBeNull();
  });

  it.each(["hi-IN", "bn-IN", "en-IN"] as const)("discloses both automation and cloning in %s", (lang) => {
    const details = { buyer: "Rani", supplier: "Textiles", amount: "500", number: "A", due: "today" };
    expect(callOpening(lang, details)).not.toContain("Asha");
    expect(callOpening(lang, { ...details, owner: "Asha" })).toMatch(/automated assistant.*Asha/);
  });
});

describe("spoken dates", () => {
  it("formats due dates in the buyer's language and leaves other text alone", () => {
    expect(spokenDate("2026-12-08", "en-IN")).toBe("8 December 2026");
    expect(spokenDate("2026-12-08", "hi-IN")).toBe("8 दिसंबर 2026");
    expect(spokenDate("soon", "hi-IN")).toBe("soon");
  });
});
