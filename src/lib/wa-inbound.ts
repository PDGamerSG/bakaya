import "server-only";
import { one, q } from "./db";
import { audit, type Business } from "./repo";
import { handleBuyerReply, isStartWord, isStopWord } from "./replies";
import { id } from "./util";
import { speechToText } from "./voice";
import { downloadWhatsappMedia } from "./wa-media";
import { phoneKey, type WaEvent, type WaMessage, type WaStatus } from "./wa-parse";

/**
 * Applies verified WhatsApp webhook events. Inbound messages go through the
 * same reply pipeline as the simulator; delivery statuses update the outbound
 * message they belong to. Every event id is processed once.
 */
export async function applyWhatsappEvents(events: WaEvent[]) {
  const results: { id: string; kind: string; result: string }[] = [];
  for (const ev of events) {
    const key = `wa:${ev.kind}:${ev.id}:${ev.kind === "status" ? ev.status : ""}`;
    const seen = await one(`SELECT id FROM webhook_events WHERE id = $1`, [key]);
    if (seen) {
      results.push({ id: ev.id, kind: ev.kind, result: "duplicate" });
      continue;
    }
    await q(`INSERT INTO webhook_events (id, source) VALUES ($1, 'whatsapp') ON CONFLICT DO NOTHING`, [key]);
    const result = ev.kind === "status" ? await applyStatus(ev) : await applyMessage(ev);
    results.push({ id: ev.id, kind: ev.kind, result });
  }
  return results;
}

async function applyStatus(ev: WaStatus): Promise<string> {
  const rows = await q<{ id: string }>(
    `UPDATE messages SET delivery = COALESCE(delivery, '{}'::jsonb) || jsonb_build_object('status', $2::text, 'status_at', $3::text, 'error', $4::text)
     WHERE delivery->>'message_id' = $1 RETURNING id`,
    [ev.id, ev.status, ev.timestamp ? new Date(Number(ev.timestamp) * 1000).toISOString() : new Date().toISOString(), ev.error],
  );
  return rows.length ? `status ${ev.status}` : "unknown message";
}

async function businessFor(phoneNumberId: string): Promise<Business | null> {
  const byColumn = await one<Business>(`SELECT * FROM businesses WHERE wa_phone_number_id = $1`, [phoneNumberId]);
  if (byColumn) return byColumn;
  if (phoneNumberId && phoneNumberId === process.env.WHATSAPP_PHONE_NUMBER_ID) {
    return one<Business>(`SELECT * FROM businesses WHERE id = $1`, [process.env.WHATSAPP_BUSINESS_ID || "biz_utkal"]);
  }
  return null;
}

async function applyMessage(ev: WaMessage): Promise<string> {
  const biz = await businessFor(ev.phoneNumberId);
  if (!biz) return "unknown business number";
  const buyers = await q<{ id: string; phone: string | null; language: string | null }>(`SELECT id, phone, language FROM buyers WHERE business_id = $1`, [biz.id]);
  const buyer = buyers.find((b) => phoneKey(b.phone) === phoneKey(ev.from));
  if (!buyer) {
    await audit(biz.id, null, "buyer", "whatsapp.unknown_sender", { from_last4: phoneKey(ev.from).slice(-4) });
    return "unknown sender";
  }
  const text = ev.text?.slice(0, 1000) ?? null;
  if (text && isStartWord(text)) {
    await q(`UPDATE buyers SET whatsapp_opt_in_at = now(), whatsapp_opt_in_source = 'whatsapp: buyer sent START' WHERE id = $1 AND business_id = $2`, [buyer.id, biz.id]);
    await audit(biz.id, null, "buyer", "whatsapp.opt_in", { buyer_id: buyer.id, source: "inbound START" });
    return "opted in";
  }
  // The invoice the buyer is most likely answering: the open one we wrote to last,
  // else the oldest open one.
  const inv = await one<{ id: string }>(
    `SELECT i.id FROM invoices i
       LEFT JOIN LATERAL (SELECT max(created_at) AS last_out FROM messages m WHERE m.invoice_id = i.id AND m.direction = 'out') m ON true
     WHERE i.business_id = $1 AND i.buyer_id = $2 AND i.status NOT IN ('paid','stopped')
     ORDER BY m.last_out DESC NULLS LAST, i.due_date ASC LIMIT 1`,
    [biz.id, buyer.id],
  );
  if (!inv) {
    if (text && isStopWord(text)) {
      await q(`UPDATE buyers SET whatsapp_opt_in_at = NULL, whatsapp_opt_in_source = 'withdrawn: STOP' WHERE id = $1 AND business_id = $2`, [buyer.id, biz.id]);
      await audit(biz.id, null, "buyer", "whatsapp.opt_out", { buyer_id: buyer.id });
      return "opted out";
    }
    return "no open invoice";
  }
  if (!text && ev.media) {
    // A voice note: transcribe it (Gnani, Sarvam as fallback) and read the
    // words like a typed reply. If that fails, it falls through to the owner.
    const heard = await transcribeVoiceNote(biz, inv.id, ev.media.id, buyer.language);
    if (heard) {
      const r = await handleBuyerReply(biz, inv.id, heard.slice(0, 1000), "whatsapp");
      return `voice reply ${r.intent}`;
    }
  }
  if (!text) {
    // Photos, documents and voice notes we could not hear need a person; keep a placeholder in the timeline.
    await q(`INSERT INTO messages (id,business_id,invoice_id,direction,channel,language,body) VALUES ($1,$2,$3,'in','whatsapp',NULL,$4)`, [id("msg"), biz.id, inv.id, `[${ev.type || "media"} message: open WhatsApp to view]`]);
    await audit(biz.id, inv.id, "buyer", "whatsapp.media_received", { type: ev.type, needs_owner: true });
    return `media ${ev.type}`;
  }
  const r = await handleBuyerReply(biz, inv.id, text, "whatsapp");
  return `reply ${r.intent}`;
}

async function transcribeVoiceNote(biz: Business, invoiceId: string, mediaId: string, language: string | null): Promise<string | null> {
  const audio = await downloadWhatsappMedia(mediaId, process.env.WHATSAPP_TOKEN).catch(() => null);
  if (!audio) return null;
  try {
    const stt = await speechToText({ feature: "whatsapp.stt", businessId: biz.id }, audio, { language });
    const transcript = stt.transcript.trim();
    await audit(biz.id, invoiceId, "agent", "whatsapp.voice_transcribed", { language: stt.language, provider: stt.provider, chars: transcript.length });
    return transcript || null;
  } catch {
    return null;
  }
}
