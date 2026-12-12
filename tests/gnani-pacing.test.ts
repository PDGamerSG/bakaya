import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { evonEnabled, evonJson } from "@/lib/evon";
import { GnaniQuotaError, gnaniLlmQuotaOk, gnaniPost, nextMidnightIst, takeGnaniSlot } from "@/lib/gnani";

const post = vi.fn<typeof fetch>();
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });
const quota = () => json({ error: { code: "daily_token_quota_exceeded", message: "Daily token quota of 100000 tokens used up." } }, 429);
const rate = () => json({ detail: { error_code: "RATE_LIMITED" } }, 429, { "retry-after": "1" });

beforeEach(() => {
  vi.stubGlobal("fetch", post.mockReset());
  vi.stubGlobal("gnaniLlmQuotaUntil", undefined);
  vi.stubGlobal("gnaniTokens", undefined);
  vi.stubGlobal("gnaniStamp", undefined);
  vi.stubEnv("GNANI_API_KEY", "test-key");
  vi.stubEnv("GNANI_LLM", "");
  vi.stubEnv("GNANI_RATE_PER_SECOND", "0");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Gnani pacing and quota", () => {
  it("finds the next midnight in India", () => {
    // 03:00 IST on 13 Dec is 21:30 UTC on 12 Dec; the quota resets at 00:00 IST on 14 Dec.
    expect(new Date(nextMidnightIst(Date.parse("2026-12-12T21:30:00Z"))).toISOString()).toBe("2026-12-13T18:30:00.000Z");
    // 23:59 IST on 13 Dec resets one minute later.
    expect(new Date(nextMidnightIst(Date.parse("2026-12-13T18:29:00Z"))).toISOString()).toBe("2026-12-13T18:30:00.000Z");
  });

  it("allows a burst of two, then one request a second", async () => {
    vi.stubEnv("GNANI_RATE_PER_SECOND", "1");
    let t = 1_000_000;
    const waits: number[] = [];
    const now = () => t;
    const sleep = async (ms: number) => {
      waits.push(ms);
      t += ms;
    };
    for (let i = 0; i < 4; i++) await takeGnaniSlot(now, sleep);
    expect(waits).toEqual([1000, 1000]);
  });

  it("retries once after a rate limit", async () => {
    post.mockResolvedValueOnce(rate()).mockResolvedValueOnce(json({ ok: true }));
    const res = await gnaniPost("/v1/chat/completions", { model: "evon-v3.5" });
    expect(res.status).toBe(200);
    expect(post).toHaveBeenCalledTimes(2);
  });

  it("stops calling Evon until midnight IST once the daily quota is spent", async () => {
    post.mockResolvedValueOnce(quota());
    await expect(gnaniPost("/v1/chat/completions", { model: "evon-v3.5" })).rejects.toBeInstanceOf(GnaniQuotaError);
    expect(gnaniLlmQuotaOk()).toBe(false);
    expect(evonEnabled()).toBe(false);
    const out = await evonJson({ schema: z.object({ a: z.number() }), system: "s", user: "u", ctx: { record: async () => {} } });
    expect(out).toBeNull();
    expect(post).toHaveBeenCalledTimes(1);
    expect(gnaniLlmQuotaOk(nextMidnightIst(Date.now()))).toBe(true);
  });
});
