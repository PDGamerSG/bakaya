import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { evonEnabled, evonJson } from "@/lib/evon";
import { gnaniRetryAt, gnaniUp } from "@/lib/gnani";
import { pcmWav } from "@/lib/recording";
import { sarvamJson, sarvamLlmEnabled } from "@/lib/sarvam";
import { synthesize, transcribe } from "@/lib/speech";

const post = vi.fn<typeof fetch>();
const audio = pcmWav(new Float32Array(16000 * 2));
const completion = (content: string) => Response.json({ choices: [{ message: { content } }], usage: { prompt_tokens: 30, completion_tokens: 6 } });
const opts = { system: "Extract", user: "Sharma ko 20 bori", schema: z.object({ buyer: z.string() }) };
const ctx = { record: vi.fn(async () => {}) };
const urls = () => post.mock.calls.map(([url]) => String(url));

beforeEach(() => {
  vi.stubGlobal("fetch", post.mockReset());
  vi.stubGlobal("gnaniDownUntil", undefined);
  vi.stubGlobal("gnaniLlmQuotaUntil", undefined);
  vi.stubEnv("GNANI_API_KEY", "test-key");
  vi.stubEnv("GNANI_LLM", "");
  vi.stubEnv("GNANI_RATE_PER_SECOND", "0");
  vi.stubEnv("GNANI_COOLDOWN_SECONDS", "");
  vi.stubEnv("SARVAM_API_KEY", "backup");
  vi.stubEnv("SARVAM_LLM", "");
  vi.stubEnv("SARVAM_LLM_MODEL", "");
  ctx.record.mockClear();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("Gnani outage cooldown", () => {
  it("skips Gnani for speech after a server error and sends it to Sarvam", async () => {
    post.mockResolvedValueOnce(new Response(null, { status: 502 })).mockResolvedValueOnce(Response.json({ audios: ["backup"] }));
    expect((await synthesize("Hello", "hi-IN"))?.provider).toBe("sarvam");
    expect(gnaniUp()).toBe(false);
    expect(gnaniRetryAt()).toMatch(/^\d{4}-/);
    post.mockResolvedValueOnce(Response.json({ transcript: "namaste", language_code: "hi-IN" }));
    expect((await transcribe(audio, "hi-IN")).provider).toBe("sarvam");
    expect(urls()).toEqual([
      "https://api.vachana.ai/api/v1/tts/inference",
      "https://api.sarvam.ai/text-to-speech",
      "https://api.sarvam.ai/speech-to-text",
    ]);
  });

  it("treats an unreachable or rejected key as an outage, but not a bad recording", async () => {
    post.mockResolvedValueOnce(new Response(null, { status: 400 })).mockResolvedValueOnce(Response.json({ transcript: "x" }));
    await transcribe(audio, "hi-IN");
    expect(gnaniUp()).toBe(true);
    post.mockResolvedValueOnce(new Response(null, { status: 401 })).mockResolvedValueOnce(Response.json({ transcript: "x" }));
    await transcribe(audio, "hi-IN");
    expect(gnaniUp()).toBe(false);
    vi.stubGlobal("gnaniDownUntil", undefined);
    post.mockRejectedValueOnce(new TypeError("fetch failed")).mockResolvedValueOnce(Response.json({ transcript: "x" }));
    await transcribe(audio, "hi-IN");
    expect(gnaniUp()).toBe(false);
  });

  it("tries Gnani again once the cooldown ends", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-13T10:00:00Z") });
    vi.stubEnv("GNANI_COOLDOWN_SECONDS", "30");
    post.mockRejectedValueOnce(new TypeError("fetch failed")).mockResolvedValueOnce(Response.json({ transcript: "x" }));
    await transcribe(audio, "hi-IN");
    expect(evonEnabled()).toBe(false);
    vi.setSystemTime(new Date("2026-12-13T10:00:31Z"));
    expect(gnaniUp()).toBe(true);
    expect(evonEnabled()).toBe(true);
    post.mockResolvedValueOnce(Response.json({ success: true, transcript: "back" }));
    expect(await transcribe(audio, "hi-IN")).toMatchObject({ provider: "gnani", transcript: "back" });
  });

  it("still tries Gnani during a cooldown when Sarvam is not configured", async () => {
    vi.stubEnv("SARVAM_API_KEY", "");
    vi.stubGlobal("gnaniDownUntil", Date.now() + 60_000);
    post.mockResolvedValueOnce(Response.json({ success: true, transcript: "only option" }));
    expect((await transcribe(audio, "hi-IN")).provider).toBe("gnani");
  });

  it("does not call Evon while Gnani is down", async () => {
    vi.stubGlobal("gnaniDownUntil", Date.now() + 60_000);
    expect(await evonJson({ ...opts, ctx })).toBeNull();
    expect(post).not.toHaveBeenCalled();
  });
});

describe("Sarvam chat backup", () => {
  it("sends a JSON-mode request with reasoning off and records usage", async () => {
    post.mockResolvedValueOnce(completion('{"buyer":"Sharma"}'));
    expect(await sarvamJson({ ...opts, ctx })).toEqual({ buyer: "Sharma" });
    const [url, init] = post.mock.calls[0];
    expect(url).toBe("https://api.sarvam.ai/v1/chat/completions");
    expect(new Headers(init?.headers).get("api-subscription-key")).toBe("backup");
    expect(JSON.parse(init?.body as string)).toEqual({
      model: "sarvam-105b", reasoning_effort: null, response_format: { type: "json_object" }, max_tokens: 2000, temperature: 0,
      messages: [{ role: "system", content: expect.stringMatching(/Extract\n.*JSON/) }, { role: "user", content: "Sharma ko 20 bori" }],
    });
    expect(ctx.record).toHaveBeenCalledWith({ provider: "sarvam", model: "sarvam-105b", input: 30, output: 6, cost: 0 });
  });

  it("accepts a fenced JSON reply and repairs a wrong one once", async () => {
    post.mockResolvedValueOnce(completion('```json\n{"buyer":"A"}\n```'));
    expect(await sarvamJson({ ...opts, ctx })).toEqual({ buyer: "A" });
    post.mockResolvedValueOnce(completion('{"buyer":1}')).mockResolvedValueOnce(completion('{"buyer":"B"}'));
    expect(await sarvamJson({ ...opts, ctx })).toEqual({ buyer: "B" });
  });

  it("waits once on a rate limit and returns null on server errors", async () => {
    vi.useFakeTimers();
    post.mockResolvedValueOnce(new Response(null, { status: 429, headers: { "retry-after": "1" } })).mockResolvedValueOnce(completion('{"buyer":"C"}'));
    const pending = sarvamJson({ ...opts, ctx });
    await vi.advanceTimersByTimeAsync(1000);
    expect(await pending).toEqual({ buyer: "C" });
    vi.useRealTimers();
    post.mockResolvedValueOnce(new Response(null, { status: 500 }));
    expect(await sarvamJson({ ...opts, ctx })).toBeNull();
    post.mockRejectedValueOnce(new TypeError("fetch failed"));
    expect(await sarvamJson({ ...opts, ctx })).toBeNull();
  });

  it("is off without a key or when switched off, and the model is configurable", async () => {
    vi.stubEnv("SARVAM_LLM", "off");
    expect(sarvamLlmEnabled()).toBe(false);
    expect(await sarvamJson({ ...opts, ctx })).toBeNull();
    vi.stubEnv("SARVAM_LLM", "");
    vi.stubEnv("SARVAM_API_KEY", " ");
    expect(sarvamLlmEnabled()).toBe(false);
    vi.stubEnv("SARVAM_API_KEY", "backup");
    vi.stubEnv("SARVAM_LLM_MODEL", "sarvam-105b-conversations");
    post.mockResolvedValueOnce(completion('{"buyer":"D"}'));
    await sarvamJson({ ...opts, ctx });
    expect(JSON.parse(post.mock.calls[0][1]?.body as string).model).toBe("sarvam-105b-conversations");
    expect(post).toHaveBeenCalledTimes(1);
  });
});
