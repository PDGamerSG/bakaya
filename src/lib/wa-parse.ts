/**
 * Parses WhatsApp Cloud API webhook payloads (entry[].changes[].value) into
 * flat events. Pure, so it is unit-tested without the network.
 */
export type WaMessage = { kind: "message"; phoneNumberId: string; from: string; id: string; type: string; text: string | null; timestamp: string; media?: { id: string; mime: string | null; voice: boolean } | null };
export type WaStatus = { kind: "status"; phoneNumberId: string; id: string; status: string; recipient: string; timestamp: string; error: string | null };
export type WaEvent = WaMessage | WaStatus;

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === "string" ? v : "");

/** The media id of an audio message (a voice note or a sent audio file), for transcription. */
function audioMedia(m: Obj): WaMessage["media"] {
  if (str(m.type) !== "audio") return null;
  const a = obj(m.audio);
  return str(a.id) ? { id: str(a.id), mime: str(a.mime_type) || null, voice: a.voice === true } : null;
}

function messageText(m: Obj): string | null {
  switch (str(m.type)) {
    case "text":
      return str(obj(m.text).body) || null;
    case "button":
      return str(obj(m.button).text) || str(obj(m.button).payload) || null;
    case "interactive": {
      const i = obj(m.interactive);
      return str(obj(i.button_reply).title) || str(obj(i.list_reply).title) || null;
    }
    default:
      return null; // audio, image, document, location: flagged for the owner
  }
}

export function parseWhatsappWebhook(payload: unknown): WaEvent[] {
  const root = obj(payload);
  if (root.object !== "whatsapp_business_account") return [];
  const out: WaEvent[] = [];
  for (const entry of arr(root.entry)) {
    for (const change of arr(obj(entry).changes)) {
      const c = obj(change);
      if (c.field !== "messages") continue;
      const value = obj(c.value);
      const phoneNumberId = str(obj(value.metadata).phone_number_id);
      for (const m of arr(value.messages).map(obj)) {
        if (!str(m.id) || !str(m.from)) continue;
        out.push({ kind: "message", phoneNumberId, from: str(m.from), id: str(m.id), type: str(m.type), text: messageText(m), timestamp: str(m.timestamp), media: audioMedia(m) });
      }
      for (const s of arr(value.statuses).map(obj)) {
        if (!str(s.id)) continue;
        const err = obj(arr(s.errors)[0]);
        out.push({ kind: "status", phoneNumberId, id: str(s.id), status: str(s.status), recipient: str(s.recipient_id), timestamp: str(s.timestamp), error: str(err.title) || str(err.message) || null });
      }
    }
  }
  return out;
}

/** Last ten digits, so "+91 90000 10001" and "919000010001" match. */
export function phoneKey(phone: string | null | undefined): string {
  return (phone ?? "").replace(/\D/g, "").slice(-10);
}
