import "server-only";
import { openDispute } from "./disputes";
import { acceptIfAgreed, proposeIfNeeded } from "./negotiation";
import { callTurn } from "./agent";
import { one, q } from "./db";
import { callBlockReason } from "./ladder";
import { checkEligibility, round2, settlement } from "./legal";
import { buyerCost } from "./insights";
import { audit, businessToday, getBuyer, getInvoice, HttpError, setStepStatus, type Business } from "./repo";
import { callOpening, collectionVars, normLang } from "./templates";
import { id, inr, payLink } from "./util";
import { speechToText, textToSpeech, type VoiceProvider } from "./voice";

export type Turn = { cloned?: boolean; role: "agent" | "buyer"; text: string; english?: string | null; intent?: string; at: string; payment_count?: number };
type CallRow = { id: string; invoice_id: string; language: string; turns: Turn[]; status: string; outcome: string | null; promise_date: string | null };

/** Start a browser voice call to the buyer. The judge or tester plays the buyer. */
export async function startCall(biz: Business, invoiceId: string, provider?: VoiceProvider) {
  const inv = await getInvoice(biz.id, invoiceId);
  if (!inv) throw new HttpError(404, "Invoice not found");
  const buyer = await getBuyer(biz.id, inv.buyer_id);
  if (!buyer) throw new HttpError(404, "Buyer not found");
  const today = businessToday(biz);
  const account = settlement(inv, today);
  const reason = callBlockReason(inv, account.remaining_principal, today, buyer.whatsapp_opt_in_source);
  if (reason) throw new HttpError(409, reason);
  await assertCallAllowed(biz, inv.id);
  const lang = normLang(buyer.language);
  const details = collectionVars(inv, account, buyer.contact_name || buyer.name, biz.name);
  const normal = callOpening(lang, details);
  const cloneText = callOpening(lang, { ...details, owner: biz.owner_name });
  const audio = await textToSpeech({ feature: "call.tts", businessId: biz.id, invoiceId: inv.id }, normal, lang, { provider, useClone: true, cloneText });
  const opening = audio?.cloned ? cloneText : normal;
  const callId = id("call");
  const turns: Turn[] = [{ role: "agent", text: opening, cloned: audio?.cloned ?? false, at: new Date().toISOString(), payment_count: inv.payments.length }];
  await q(`INSERT INTO calls (id,business_id,invoice_id,language,turns) VALUES ($1,$2,$3,$4,$5)`, [callId, biz.id, inv.id, lang, JSON.stringify(turns)]);
  await audit(biz.id, inv.id, "agent", "call.started", { call_id: callId, language: lang, simulated: "browser call" });
  return { call_id: callId, language: lang, agent_text: opening, audio };
}

export async function getCall(biz: Business, invoiceId: string, callId: string) {
  const c = await one<CallRow>(`SELECT * FROM calls WHERE id = $1 AND invoice_id = $2 AND business_id = $3`, [callId, invoiceId, biz.id]);
  if (!c) throw new HttpError(404, "Call not found");
  return c;
}

export async function callTurnFromBuyer(biz: Business, invoiceId: string, callId: string, input: { audio?: Blob | null; text?: string | null; provider?: VoiceProvider }) {
  const call = await getCall(biz, invoiceId, callId);
  if (call.status !== "live") throw new HttpError(409, "Call has ended");
  const lang = normLang(call.language);
  const ctx = { businessId: biz.id, invoiceId };

  let utterance = input.text?.trim() || "";
  let heardLanguage: string | null = lang;
  if (!utterance && input.audio) {
    // Buyers code-mix; let the recogniser auto-detect rather than forcing the call language.
    const stt = await speechToText({ ...ctx, feature: "call.stt" }, input.audio, { language: lang === "od-IN" ? lang : null, provider: input.provider });
    utterance = stt.transcript.trim();
    heardLanguage = stt.language;
  }
  if (!utterance) throw new HttpError(400, "Nothing was heard. Please speak again.");

  const inv = (await getInvoice(biz.id, invoiceId))!;
  const buyer = (await getBuyer(biz.id, inv.buyer_id))!;
  const today = businessToday(biz);
  const account = settlement(inv, today);
  if (account.remaining_principal <= 0) throw new HttpError(409, "This invoice is already settled.");

  // A short "yes" to an open instalment proposal becomes the plan, without asking the model.
  const agreed = await acceptIfAgreed(biz, inv, utterance, lang, "voice_call");
  if (agreed) {
    const at = new Date().toISOString();
    const turns: Turn[] = [...call.turns, { role: "buyer", text: utterance, intent: "plan_agreed", at }, { role: "agent", text: agreed.reply, english: agreed.english, at }];
    await q(`UPDATE calls SET turns = $2, outcome = 'plan_agreed' WHERE id = $1 AND business_id = $3`, [callId, JSON.stringify(turns), biz.id]);
    await audit(biz.id, invoiceId, "buyer", "call.turn", { call_id: callId, intent: "plan_agreed" });
    const audio = await textToSpeech({ ...ctx, feature: "call.tts" }, agreed.reply, lang, { provider: input.provider, useClone: call.turns[0]?.cloned });
    return { heard: utterance, heard_language: heardLanguage, intent: "plan_agreed", promise_date: null, promise_amount: null, document_requested: null, dispute_reason: null, reply: agreed.reply, reply_english: agreed.english, end_call: false, call_status: "live", audio };
  }

  const history = call.turns.map((t) => ({ role: t.role, text: t.text }));
  const turn = await callTurn(ctx, {
    lang,
    today,
    buyer: buyer.contact_name || buyer.name,
    supplier: biz.name,
    number: inv.number,
    balance: account.remaining_principal,
    dueDate: inv.due_date,
    daysOverdue: account.interest.daysOverdue,
    interest: account.interest_so_far,
    history,
    utterance,
    leverage: buyerCost(inv, buyer.name, today, checkEligibility(biz).eligible)
      .items.filter((i) => i.status === "now" && i.id !== "s16_interest")
      .map((i) => i.label),
  });

  // Needs time or pays part: code proposes a plan inside the owner's limits.
  const offer = await proposeIfNeeded(biz, inv, turn, lang, "voice_call");
  if (offer) {
    turn.reply = `${turn.reply} ${offer.text}`;
    turn.reply_english = `${turn.reply_english} ${offer.english}`;
    turn.end_call = false;
  }

  const now = new Date().toISOString();
  const turns: Turn[] = [...call.turns, { role: "buyer", text: utterance, intent: turn.intent, at: now }, { role: "agent", text: turn.reply, english: turn.reply_english, at: now }];
  const ended = turn.end_call || turns.length >= 14;
  const promise = turn.intent === "promise_to_pay" && turn.promise_date ? turn.promise_date : call.promise_date;
  await q(`UPDATE calls SET turns = $2, outcome = $3, promise_date = $4, status = $5, ended_at = CASE WHEN $5::text = 'ended' THEN now() ELSE ended_at END WHERE id = $1 AND business_id = $6`, [
    callId,
    JSON.stringify(turns),
    turn.intent,
    promise,
    ended ? "ended" : "live",
    biz.id,
  ]);
  await audit(biz.id, invoiceId, "buyer", "call.turn", { call_id: callId, intent: turn.intent });
  if (turn.intent === "promise_to_pay" && turn.promise_date) {
    await q(`UPDATE invoices SET status = 'promised', promise_date = $3 WHERE id = $1 AND business_id = $2 AND status <> 'paid'`, [invoiceId, biz.id, turn.promise_date]);
    await audit(biz.id, invoiceId, "buyer", "promise_to_pay", { date: turn.promise_date, amount: turn.promise_amount, via: "voice_call" });
  } else if (turn.intent === "dispute") {
    await openDispute(biz, invoiceId, { reason: turn.dispute_reason, channel: "voice_call" });
  } else if (turn.intent === "stop") {
    await q(`UPDATE invoices SET status = 'stopped' WHERE id = $1 AND business_id = $2 AND status <> 'paid'`, [invoiceId, biz.id]);
    await q(`UPDATE buyers SET whatsapp_opt_in_at = NULL, whatsapp_opt_in_source = 'withdrawn: STOP' WHERE id = $1 AND business_id = $2`, [buyer.id, biz.id]);
    await audit(biz.id, invoiceId, "buyer", "contact_stopped", { via: "voice_call", buyer_id: buyer.id });
  } else if (turn.intent === "request_human") {
    await audit(biz.id, invoiceId, "buyer", "human_callback_requested", { via: "voice_call" });
  }
  if (ended) await finishCall(biz, invoiceId, callId);
  const audio = await textToSpeech({ ...ctx, feature: "call.tts" }, turn.reply, lang, { provider: input.provider, useClone: call.turns[0]?.cloned });
  return { heard: utterance, heard_language: heardLanguage, ...turn, call_status: ended ? "ended" : "live", audio };
}

export async function finishCall(biz: Business, invoiceId: string, callId: string) {
  const call = await getCall(biz, invoiceId, callId);
  if (call.status === "live") await q(`UPDATE calls SET status = 'ended', ended_at = now() WHERE id = $1 AND business_id = $2`, [callId, biz.id]);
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

const PAY_LINK_LINE: Record<string, (v: { buyer: string; amount: string }) => string> = {
  "en-IN": (v) => `I have sent the payment link for ${v.amount} to your WhatsApp. You can pay now while we are on the call, and I will confirm as soon as it arrives.`,
  "hi-IN": (v) => `मैंने ${v.amount} का payment link आपके WhatsApp पर भेज दिया है। आप call पर रहते हुए अभी भुगतान कर सकते हैं, पैसा आते ही मैं पुष्टि कर दूँगी।`,
  "od-IN": (v) => `ମୁଁ ${v.amount} ର payment link ଆପଣଙ୍କ WhatsApp କୁ ପଠାଇଛି। call ରେ ଥାଇ ଏବେ ଦେୟ କରିପାରିବେ, ଟଙ୍କା ଆସିବା ମାତ୍ରେ ମୁଁ ନିଶ୍ଚିତ କରିବି।`,
  "bn-IN": (v) => `আমি ${v.amount}-এর payment link আপনার WhatsApp-এ পাঠিয়েছি। call-এ থাকতেই এখন পেমেন্ট করতে পারেন, টাকা এলেই আমি নিশ্চিত করব।`,
};

const PAID_LINE: Record<string, (v: { buyer: string; amount: string; supplier: string }) => string> = {
  "en-IN": (v) => `Thank you, ${v.buyer}. ${v.amount} has just been received by ${v.supplier}. The invoice is now settled and the reminders have stopped.`,
  "hi-IN": (v) => `धन्यवाद ${v.buyer} जी। ${v.supplier} को ${v.amount} अभी मिल गए हैं। Invoice का भुगतान पूरा हो गया है और reminders बंद हो गए हैं।`,
  "od-IN": (v) => `ଧନ୍ୟବାଦ ${v.buyer}। ${v.supplier} ଙ୍କୁ ${v.amount} ଏବେ ମିଳିଗଲା। Invoice ର ଦେୟ ସମ୍ପୂର୍ଣ୍ଣ ହେଲା, reminder ବନ୍ଦ ହୋଇଗଲା।`,
  "bn-IN": (v) => `ধন্যবাদ ${v.buyer}। ${v.supplier} এইমাত্র ${v.amount} পেয়েছেন। Invoice-এর পেমেন্ট সম্পূর্ণ, reminder বন্ধ হয়ে গেছে।`,
};

const PART_PAID_LINE: typeof PAID_LINE = {
  "en-IN": (v) => `Thank you, ${v.buyer}. ${v.supplier} has received your part payment of ${v.amount}.`,
  "hi-IN": (v) => `धन्यवाद ${v.buyer} जी। ${v.supplier} को आपका ${v.amount} का आंशिक भुगतान मिल गया है।`,
  "od-IN": (v) => `ଧନ୍ୟବାଦ ${v.buyer}। ${v.supplier} ଆପଣଙ୍କର ${v.amount} ଆଂଶିକ ଦେୟ ପାଇଛନ୍ତି।`,
  "bn-IN": (v) => `ধন্যবাদ ${v.buyer}। ${v.supplier} আপনার ${v.amount} আংশিক পেমেন্ট পেয়েছেন।`,
};

const EN_PAY_LINK = (amount: string) => PAY_LINK_LINE["en-IN"]({ buyer: "", amount });

/**
 * Pay during the call: the agent sends the pay link while the buyer is still
 * on the line, then confirms the moment the signed payment event lands.
 * The amount is the balance from the ledger, never a model's number.
 */
export async function sendPayLinkDuringCall(biz: Business, invoiceId: string, callId: string, provider?: VoiceProvider) {
  const call = await getCall(biz, invoiceId, callId);
  if (call.status !== "live") throw new HttpError(409, "Call has ended");
  const inv = (await getInvoice(biz.id, invoiceId))!;
  if (inv.status === "paid") throw new HttpError(409, "Invoice is already paid");
  const buyer = (await getBuyer(biz.id, inv.buyer_id))!;
  const { remaining_principal: balance } = settlement(inv, businessToday(biz));
  if (!balance) throw new HttpError(409, "This invoice is already settled.");
  const lang = normLang(call.language);
  const amount = `₹${inr(balance)}`;
  const text = (PAY_LINK_LINE[lang] ?? PAY_LINK_LINE["en-IN"])({ buyer: buyer.contact_name || buyer.name, amount });
  const link = payLink(inv.pay_token);
  const msgId = id("msg");
  await q(`INSERT INTO messages (id,business_id,invoice_id,direction,channel,stage,language,body,body_en) VALUES ($1,$2,$3,'out','whatsapp','call_pay_link',$4,$5,$6)`, [
    msgId,
    biz.id,
    inv.id,
    buyer.language,
    `${biz.name}: ${amount} · ${inv.number} · ${link}`,
    `${biz.name}: ${amount} for invoice ${inv.number}. Pay here: ${link}`,
  ]);
  const turns: Turn[] = [...call.turns, { role: "agent", text, english: lang === "en-IN" ? null : EN_PAY_LINK(amount), intent: "pay_link_sent", at: new Date().toISOString() }];
  await q(`UPDATE calls SET turns = $2 WHERE id = $1 AND business_id = $3`, [callId, JSON.stringify(turns), biz.id]);
  await audit(biz.id, inv.id, "agent", "call.pay_link_sent", { call_id: callId, amount: balance });
  const audio = await textToSpeech({ feature: "call.tts", businessId: biz.id, invoiceId: inv.id }, text, lang, { provider, useClone: call.turns[0]?.cloned });
  return { agent_text: text, agent_english: lang === "en-IN" ? null : EN_PAY_LINK(amount), pay_url: link, amount: balance, audio };
}

/**
 * The opening and each acknowledgement record how many ledger entries were
 * already present. Never announce an older receipt or a non-cash credit.
 */
export async function callStatus(biz: Business, invoiceId: string, callId: string, provider?: VoiceProvider) {
  const call = await getCall(biz, invoiceId, callId);
  const inv = (await getInvoice(biz.id, invoiceId))!;
  const acked = call.turns.some((t) => t.intent === "paid_on_call");
  const idle = { call_status: call.status, invoice_status: inv.status, paid_on_call: acked, ack: null };
  const seen = call.turns.findLast((t) => t.payment_count !== undefined)?.payment_count;
  if (call.status !== "live" || acked || seen === inv.payments.length) return idle;
  const full = inv.status === "paid";
  if (seen === undefined && !full) return idle;
  const { last_payment } = settlement({ ...inv, status: "unpaid", payments: inv.payments.slice(seen) }, businessToday(biz));
  if (!last_payment) return idle;
  const buyer = (await getBuyer(biz.id, inv.buyer_id))!;
  const lang = normLang(call.language);
  const received = round2(last_payment.amount + (inv.interest_settled?.received ?? 0));
  const amount = `₹${inr(received)}`;
  const v = { buyer: buyer.contact_name || buyer.name, amount, supplier: biz.name };
  const lines = full ? PAID_LINE : PART_PAID_LINE;
  const text = lines[lang](v);
  const english = lang === "en-IN" ? null : lines["en-IN"](v);
  const intent = full ? "paid_on_call" : "part_paid_on_call";
  const turns: Turn[] = [...call.turns, { role: "agent", text, english, intent, at: new Date().toISOString(), payment_count: inv.payments.length }];
  const updated = await one(`UPDATE calls SET turns = $2, outcome = $4 WHERE id = $1 AND business_id = $3 AND status = 'live' AND turns = $5::jsonb RETURNING id`,
    [callId, JSON.stringify(turns), biz.id, intent, JSON.stringify(call.turns)]);
  if (!updated) return idle;
  await audit(biz.id, inv.id, "agent", "call.paid_during_call", { call_id: callId, amount: received, full });
  const audio = await textToSpeech({ feature: "call.tts", businessId: biz.id, invoiceId: inv.id }, text, lang, { provider, useClone: call.turns[0]?.cloned });
  return { call_status: call.status, invoice_status: inv.status, paid_on_call: full, ack: { agent_text: text, agent_english: english, audio } };
}
