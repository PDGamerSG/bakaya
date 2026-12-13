import { expect, it } from "vitest";
import { downloadWhatsappMedia } from "@/lib/wa-media";

it("resolves the media URL, then downloads it with the bearer token", async () => {
  const calls: { url: string; auth: string | undefined }[] = [];
  const fake = (async (url: string, init?: RequestInit) => {
    calls.push({ url, auth: (init?.headers as Record<string, string>)?.Authorization });
    if (url.endsWith("/123")) return Response.json({ url: "https://lookaside.example/audio", mime_type: "audio/ogg; codecs=opus", file_size: 4 });
    return new Response(new Uint8Array([1, 2, 3, 4]));
  }) as typeof fetch;
  const blob = await downloadWhatsappMedia("123", "tok", fake);
  expect(blob?.size).toBe(4);
  expect(blob?.type).toBe("audio/ogg");
  expect(calls.map((c) => c.url)).toEqual(["https://graph.facebook.com/v27.0/123", "https://lookaside.example/audio"]);
  expect(calls.every((c) => c.auth === "Bearer tok")).toBe(true);
});

it("refuses without a token, with a bad id, or when the file is too large", async () => {
  const big = (async () => Response.json({ url: "https://x.example/a", file_size: 5_000_000 })) as unknown as typeof fetch;
  expect(await downloadWhatsappMedia("123", undefined)).toBeNull();
  expect(await downloadWhatsappMedia("../me", "tok")).toBeNull();
  expect(await downloadWhatsappMedia("123", "tok", big)).toBeNull();
});
