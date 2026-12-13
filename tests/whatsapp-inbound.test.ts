import { describe, expect, it } from "vitest";
import { isStartWord, isStopWord } from "@/lib/keywords";
import { parseWhatsappWebhook, phoneKey } from "@/lib/wa-parse";

const wrap = (value: object) => ({ object: "whatsapp_business_account", entry: [{ id: "WABA", changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { display_phone_number: "919000000001", phone_number_id: "PNID" }, ...value } }] }] });

describe("WhatsApp webhook parsing", () => {
  it("reads text, button and interactive replies", () => {
    const ev = parseWhatsappWebhook(
      wrap({
        contacts: [{ wa_id: "919000010001" }],
        messages: [
          { from: "919000010001", id: "wamid.1", timestamp: "1797000000", type: "text", text: { body: "Will pay on 20 Dec" } },
          { from: "919000010001", id: "wamid.2", timestamp: "1797000001", type: "button", button: { text: "Stop reminders", payload: "STOP" } },
          { from: "919000010001", id: "wamid.3", timestamp: "1797000002", type: "interactive", interactive: { type: "button_reply", button_reply: { id: "b1", title: "Yes" } } },
          { from: "919000010001", id: "wamid.4", timestamp: "1797000003", type: "audio", audio: { id: "media1" } },
        ],
      }),
    );
    expect(ev.map((e) => (e.kind === "message" ? e.text : null))).toEqual(["Will pay on 20 Dec", "Stop reminders", "Yes", null]);
    expect(ev[0]).toMatchObject({ kind: "message", phoneNumberId: "PNID", from: "919000010001", id: "wamid.1" });
  });
  it("keeps the media id of a voice note for transcription", () => {
    const ev = parseWhatsappWebhook(wrap({ messages: [
      { from: "919000010001", id: "wamid.5", timestamp: "1797000004", type: "audio", audio: { id: "1234567890", mime_type: "audio/ogg; codecs=opus", voice: true } },
      { from: "919000010001", id: "wamid.6", timestamp: "1797000005", type: "text", text: { body: "ok" } },
    ] }));
    expect(ev[0]).toMatchObject({ text: null, media: { id: "1234567890", mime: "audio/ogg; codecs=opus", voice: true } });
    expect(ev[1]).toMatchObject({ media: null });
  });
  it("reads delivery statuses with errors", () => {
    const ev = parseWhatsappWebhook(wrap({ statuses: [{ id: "wamid.out", status: "failed", recipient_id: "919000010001", timestamp: "1797000000", errors: [{ code: 131026, title: "Message undeliverable" }] }] }));
    expect(ev).toEqual([{ kind: "status", phoneNumberId: "PNID", id: "wamid.out", status: "failed", recipient: "919000010001", timestamp: "1797000000", error: "Message undeliverable" }]);
  });
  it("ignores other objects and malformed input", () => {
    expect(parseWhatsappWebhook({ object: "page", entry: [] })).toEqual([]);
    expect(parseWhatsappWebhook(null)).toEqual([]);
    expect(parseWhatsappWebhook({ object: "whatsapp_business_account", entry: [{ changes: [{ field: "messages", value: { messages: [{ type: "text" }] } }] }] })).toEqual([]);
  });
  it("matches phone numbers on the last ten digits", () => {
    expect(phoneKey("+91 90000 10001")).toBe(phoneKey("919000010001"));
    expect(phoneKey(null)).toBe("");
  });
});

describe("consent keywords", () => {
  it("recognises STOP in four languages, exact message only", () => {
    for (const w of ["STOP", "stop", " Stop. ", "unsubscribe", "बंद", "ବନ୍ଦ", "বন্ধ"]) expect(isStopWord(w)).toBe(true);
    for (const w of ["don't stop calling me", "stopped payment", "will pay"]) expect(isStopWord(w)).toBe(false);
  });
  it("recognises START and YES as opt-in", () => {
    for (const w of ["START", "yes", "Yes!", "subscribe"]) expect(isStartWord(w)).toBe(true);
    expect(isStartWord("yes I will pay tomorrow")).toBe(false);
  });
});
