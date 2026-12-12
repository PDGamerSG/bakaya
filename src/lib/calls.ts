import "server-only";
import { callTurn } from "./agent";
import { one, q } from "./db";
import { daysBetween, statutoryInterest, checkEligibility } from "./legal";
import { buyerCost } from "./insights";
import { audit, businessToday, getBuyer, getInvoice, HttpError, setStepStatus, type Business } from "./repo";
import { callOpening, normLang } from "./templates";
import { id, inr } from "./util";
import { speechToText, textToSpeech, type VoiceProvider } from "./voice";

export type Turn = { role: "agent" | "buyer"; text: string; english?: string | null; intent?: string; at: string };
type CallRow = { id: string; invoice_id: string; language: string; turns: Turn[]; status: string; outcome: string | null; promise_date: string | null };

/** Start a browser voice call to the buyer. The judge or tester plays the buyer. */
export async function startCall(biz: Business, invoiceId: string, provider: VoiceProvider) {
  const inv = await getInvoice(biz.id, invoiceId);
  if (!inv) throw new HttpError(404, "Invoice not found");
  if (inv.status === "paid") throw new HttpError(409, "Invoice is already paid");
  if (inv.status === "stopped") throw new HttpError(409, "Buyer asked to stop contact");
  const buyer = (await getBuyer(biz.id, inv.buyer_id))!;
  await assertCallAllowed(biz, inv.id);
  const lang = normLang(buyer.language);
  const opening = callOpening(lang, { buyer: buyer.contact_name || buyer.name, supplier: biz.name, number: inv.number, amount: inr(inv.total), due: inv.due_date });
  const callId = id("call");
  const turns: Turn[] = [{ role: "agent", text: opening, at: new Date().toISOString() }];
  await q(`INSERT INTO calls (id,business_id,invoice_id,language,turns) VALUES ($1,$2,$3,$4,$5)`, [callId, biz.id, inv.id, lang, JSON.stringify(turns)]);
  await audit(biz.id, inv.id, "agent", "call.started", { call_id: callId, language: lang, simulated: "browser call" });
  const audio = await textToSpeech({ feature: "call.tts", businessId: biz.id, invoiceId: inv.id }, opening, lang, { provider });
  return { call_id: callId, language: lang, agent_text: opening, audio };
}

export async function getCall(biz: Business, invoiceId: string, callId: string) {
  const c = await one<CallRow>(`SELECT * FROM calls WHERE id = $1 AND invoice_id = $2 AND business_id = $3`, [callId, invoiceId, biz.id]);
  if (!c) throw new HttpError(404, "Call not found");
  return c;
}

export async function callTurnFromBuyer(biz: Business, invoiceId: string, callId: string, input: { audio?: Blob | null; text?: string | null; provider: VoiceProvider }) {
  const call = await getCall(biz, invoiceId, callId);
  if (call.status !== "live") throw new HttpError(409, "Call has ended");
  const inv = (await getInvoice(biz.id, invoiceId))!;
  const buyer = (await getBuyer(biz.id, inv.buyer_id))!;
  const lang = normLang(call.language);
  const ctx = { businessId: biz.id, invoiceId };

  let utterance = input.text?.trim() || "";
  let heardLanguage: string | null = lang;
  if (!utterance && input.audio) {
    // Buyers code-mix; let the recogniser auto-detect rather than forcing the call language.
    const stt = await speechToText({ ...ctx, feature: "call.stt" }, input.audio, { language: null, provider: input.provider });
    utterance = stt.transcript.trim();
    heardLanguage = stt.language;
  }
  if (!utterance) throw new HttpError(400, "Nothing was heard. Please speak again.");

  const today = businessToday(biz);
  const history = call.turns.map((t) => ({ role: t.role, text: t.text }));
  const turn = await callTurn(ctx, {
    lang,
    today,
    buyer: buyer.contact_name || buyer.name,
    supplier: biz.name,
    number: inv.number,
    total: inv.total,
    dueDate: inv.due_date,
    daysOverdue: Math.max(0, daysBetween(inv.due_date, today)),
    interest: statutoryInterest(inv.total, inv.due_date, today).interest,
    history,
    utterance,
    leverage: buyerCost(inv, buyer.name, today, checkEligibility(biz).eligible)
      .items.filter((i) => i.status === "now" && i.id !== "s16_interest")
      .map((i) => i.label),
  });

  const now = new Date().toISOString();
  const turns: Turn[] = [...call.turns, { role: "buyer", text: utterance, intent: turn.intent, at: now }, { role: "agent", text: turn.reply, english: turn.reply_english, at: now }];
  const ended = turn.end_call || turns.length >= 14;
  const promise = turn.intent === "promise_to_pay" && turn.promise_date ? turn.promise_date : call.promise_date;
  await q(`UPDATE calls SET turns = $2, outcome = $3, promise_date = $4, status = $5, ended_at = CASE WHEN $5::text = 'ended' THEN now() ELSE ended_at END WHERE id = $1`, [
    callId,
    JSON.stringify(turns),
    turn.intent,
    promise,
    ended ? "ended" : "live",
  ]);
  if (turn.intent === "promise_to_pay" && turn.promise_date) {
    await q(`UPDATE invoices SET status = 'promised', promise_date = $3 WHERE id = $1 AND business_id = $2 AND status <> 'paid'`, [invoiceId, biz.id, turn.promise_date]);
    await audit(biz.id, invoiceId, "buyer", "promise_to_pay", { date: turn.promise_date, amount: turn.promise_amount, via: "voice_call" });
  } else if (turn.intent === "dispute") {
    await q(`UPDATE invoices SET status = 'disputed' WHERE id = $1 AND business_id = $2 AND status <> 'paid'`, [invoiceId, biz.id]);
    await audit(biz.id, invoiceId, "buyer", "dispute_raised", { reason: turn.dispute_reason, via: "voice_call" });
  } else if (turn.intent === "stop") {
    await q(`UPDATE invoices SET status = 'stopped' WHERE id = $1 AND business_id = $2 AND status <> 'paid'`, [invoiceId, biz.id]);
    await audit(biz.id, invoiceId, "buyer", "contact_stopped", { via: "voice_call" });
  } else if (turn.intent === "request_human") {
    await audit(biz.id, invoiceId, "buyer", "human_callback_requested", { via: "voice_call" });
  }
  if (ended) await finishCall(biz, invoiceId, callId);
  const audio = await textToSpeech({ ...ctx, feature: "call.tts" }, turn.reply, lang, { provider: input.provider });
  return { heard: utterance, heard_language: heardLanguage, ...turn, call_status: ended ? "ended" : "live", audio };
}

export async function finishCall(biz: Business, invoiceId: string, callId: string) {
  const call = await getCall(biz, invoiceId, callId);
  if (call.status === "live") await q(`UPDATE calls SET status = 'ended', ended_at = now() WHERE id = $1`, [callId]);
  await setStepStatus(biz.id, invoiceId, "voice_call", "done", { call_id: callId, outcome: call.outcome, promise_date: call.promise_date });
  await audit(biz.id, invoiceId, "agent", "call.ended", { call_id: callId, outcome: call.outcome, promise_date: call.promise_date, turns: call.turns.length });
  return getCall(biz, invoiceId, callId);
}

/**
 * Call-safety rules. Best practice borrowed from RBI's recovery-agent code
 * (not binding on a supplier chasing its own invoice): calls only between
 * 08:00 and 19:00 IST, at most CALLS_PER_DAY attempts per invoice per day,
 * and never after the buyer said STOP. Hours are enforced only when
 * CALL_HOURS_ENFORCED=true, so the demo works at night.
 */
export const CALL_POLICY = {
  hours_ist: "08:00-19:00",
  hours_enforced: process.env.CALL_HOURS_ENFORCED === "true",
  max_attempts_per_day: Number(process.env.CALLS_PER_DAY ?? 3),
  discloses_automation: true,
  honours_stop: true,
};

async function assertCallAllowed(biz: Business, invoiceId: string) {
  if (CALL_POLICY.hours_enforced) {
    const hour = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date()));
    if (hour < 8 || hour >= 19) throw new HttpError(409, "Calls are allowed only between 08:00 and 19:00 IST");
  }
  const n = await one<{ n: number }>(`SELECT count(*)::int AS n FROM calls WHERE business_id = $1 AND invoice_id = $2 AND created_at > now() - interval '1 day'`, [biz.id, invoiceId]);
  if (Number(n?.n ?? 0) >= CALL_POLICY.max_attempts_per_day) throw new HttpError(429, `At most ${CALL_POLICY.max_attempts_per_day} calls per invoice per day`);
}
