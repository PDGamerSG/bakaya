import { runTool, scriptLanguage, type Snapshot, type ToolName } from "./ask-tools";

const week = /\b(week|weekly|7 days?|seven days?|haft\w*|saptah)\b|हफ्त|हफ़्त|सप्ताह|ସପ୍ତାହ|সপ্তাহ/;
const month = /\b(month|monthly|30 days?|mahin\w*|maheen\w*)\b|महीन|माह|ମାସ|মাস/;
const today = /\b(today|aaj|aj)\b|आज|ଆଜି|আজ/;
const words = (s: string): string[] => s.normalize().toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];

// Match whole words in a question, including buyers with only paid invoices.
// A shared surname or company suffix alone must never pick an arbitrary ledger.
function namedBuyer(snap: Snapshot, question: string) {
  const names = new Map([...snap.buyers, ...snap.invoices].map((b) => [b.buyer_id, b.buyer_name]));
  const text = ` ${words(question).join(" ")} `;
  const explicit = question.match(/\bdoes (.+?) owe\b/)?.[1];
  let best = 0;
  let match: string | null = null;
  for (const name of names.values()) {
    const parts = words(name);
    if (explicit && !` ${parts.join(" ")} `.includes(` ${words(explicit).join(" ")} `)) continue;
    // Accept a distinctive prefix ("Shree Ram"), never a suffix like "Textiles".
    let score = parts.length;
    while (score && !text.includes(` ${parts.slice(0, score).join(" ")} `)) score--;
    if (!score || (score === 1 && (parts[0].length < 2 || /^(the|and|pvt|private|ltd|limited|co)$/.test(parts[0])))) continue;
    if (score > best) {
      best = score;
      match = name;
    } else if (score === best) match = null;
  }
  return match;
}

export function routeQuestion(snap: Snapshot, question: string) {
  const q = question.toLowerCase();
  const buyer = namedBuyer(snap, q);
  if (buyer) return { intent: "buyer", buyer } as const;
  if (/\bdoes .+? owe\b|\b(?:history|profile|balance of)\b/.test(q)) return { intent: "unknownBuyer" } as const;
  if (/(?:\b45\b|४५|୪୫|৪৫|forty[- ]five)/.test(q)) return { intent: "ageing" } as const;
  if (/interest|bya+[jz]|\bs[ou]+d\b|ब्याज|ब्याज़|सूद|ସୁଧ|সুদ/.test(q)) return { intent: "interest" } as const;
  if (/promis|commitment|[wv]a+d[ae]|वादा|वादे|वादों|ପ୍ରତିଶ୍ରୁତି|କଥା ଦେ|প্রতিশ্রুতি|কথা দি/.test(q)) return { intent: "promises" } as const;
  if (/disput|complaint|jhagd|vivad|विवाद|शिकायत|ବିବାଦ|ଅଭିଯୋଗ|বিবাদ|বিরোধ|অভিযোগ/.test(q)) return { intent: "disputes" } as const;
  if (/\bmost\b|biggest|largest|top buyer|sabse (?:[jz]y?a+da|adhik)|सबसे|सर्वाधिक|ସବୁଠ|ସର୍ବାଧିକ|সবচেয়ে|সবচেয়ে|সব থেকে|সর্বাধিক/.test(q)) return { intent: "top" } as const;
  if (/overdue|past due|\blate\b|delay|deri|deyri|समय पार|समय निकल|देरी|देर हो|तारीख निकल|विलंब|ବିଳମ୍ବ|ଡେରି|ପାର ହୋଇ|দেরি|বিলম্ব|পেরি|বকেয়া|বকেয়া/.test(q)) return { intent: "overdue" } as const;
  if (/action|task|what (?:(?:should|can|do) (?:i|we) (?:do|need|review|call)|to do)|to[- ]?do\b|approv|follow.?up|kya kar|kaam|करना|करूँ|करूं|काम|क्या कर|କରିବ|କାମ|করব|কাজ/.test(q)) return { intent: "actions" } as const;
  if (week.test(q) || month.test(q) || /forecast|expect|cash|incoming|aayega|ayega|milega|आएगा|मिलेगा|ଆସିବ|ମିଳିବ|আসবে|পাব/.test(q)) return { intent: "forecast" } as const;
  if (/outstanding|total|unpaid|owed|owes?|due|ba+[kq]i|ba+ka+ya|बाकी|बकाया|ବାକି|ବକେୟା|বাকি|পাওনা|মোট/.test(q)) return { intent: "outstanding" } as const;
  return { intent: "help" } as const;
}

const inr = (n: number) => "₹" + n.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });

/** Only the question selects the language. All reported facts come from the tools. */
export function answerQuestion(snap: Snapshot, question: string) {
  const language = scriptLanguage(question) ?? "en-IN";
  const say = (en: string, hi: string, od: string, bn: string) =>
    ({ "en-IN": en, "hi-IN": hi, "od-IN": od, "bn-IN": bn })[language];
  const tool_calls: { name: ToolName; input: unknown }[] = [];
  function read(name: ToolName, input: unknown = {}) {
    tool_calls.push({ name, input });
    return runTool(snap, name, input);
  }
  const reply = (answer: string) => ({ answer, language, tool_calls, today: snap.today, source: "template" as const });
  const q = question.toLowerCase();
  const route = routeQuestion(snap, q);
  switch (route.intent) {
    case "top":
    case "interest":
    case "overdue":
    case "outstanding": {
      const s = read("business_summary");
      if (!s.top_buyers) break;
      if (route.intent === "top") {
        const b = s.top_buyers[0];
        if (!b || !b.owes) return reply(say("No buyer has an outstanding balance.", "किसी खरीदार पर बकाया नहीं है।", "କୌଣସି କ୍ରେତାଙ୍କର ବାକି ନାହିଁ।", "কোনও ক্রেতার বাকি নেই।"));
        const amount = inr(b.owes);
        return reply(say(`${b.buyer} owes the most, ${amount}.`, `${b.buyer} पर सबसे ज़्यादा ${amount} बकाया है।`, `${b.buyer} ଙ୍କର ସବୁଠାରୁ ଅଧିକ ${amount} ବାକି ଅଛି।`, `${b.buyer}-এর কাছে সবচেয়ে বেশি ${amount} বাকি।`));
      }
      if (route.intent === "interest") {
        const amount = inr(s.interest_accrued);
        return reply(say(`Interest accrued so far is ${amount}.`, `अब तक ${amount} ब्याज लगा है।`, `ଏପର୍ଯ୍ୟନ୍ତ ${amount} ସୁଧ ହୋଇଛି।`, `এখন পর্যন্ত ${amount} সুদ জমেছে।`));
      }
      if (route.intent === "overdue") {
        const amount = inr(s.overdue), n = s.overdue_invoices;
        return reply(say(`${amount} is overdue across ${n} ${n === 1 ? "invoice" : "invoices"}.`, `${n} बिलों की तारीख निकल गई है। कुल ${amount} देय है।`, `${n}ଟି ବିଲ୍‌ର ତାରିଖ ପାର ହୋଇଛି। ମୋଟ ${amount} ବାକି ଅଛି।`, `${n}টি বিলের সময় পেরিয়ে গেছে। মোট ${amount} বাকি।`));
      }
      const amount = inr(s.outstanding), n = s.open_invoices;
      return reply(say(`${amount} is outstanding across ${n} ${n === 1 ? "invoice" : "invoices"}.`, `${n} बिलों में कुल ${amount} बकाया है।`, `${n}ଟି ବିଲ୍‌ରେ ମୋଟ ${amount} ବାକି ଅଛି।`, `${n}টি বিলে মোট ${amount} বাকি।`));
    }
    case "ageing": {
      const s = read("receivables_ageing");
      if (s.beyond_45_days === undefined) break;
      const amount = inr(s.beyond_45_days);
      return reply(say(`${amount} is more than 45 days overdue.`, `${amount} की देरी 45 दिन से ज़्यादा है।`, `45 ଦିନରୁ ଅଧିକ ବିଳମ୍ବ ହୋଇଥିବା ବାକି ରାଶି ${amount}।`, `45 দিনের বেশি দেরি হয়েছে এমন বিলের বাকি ${amount}।`));
    }
    case "forecast": {
      const s = read("cash_forecast");
      if (!("expected_week" in s)) break;
      const weekly = week.test(q);
      const days = weekly ? 7 : s.horizon_days;
      const amount = inr(weekly ? s.expected_week : s.expected);
      return reply(say(`Expected receipts over the next ${days} days are about ${amount}.`, `अगले ${days} दिनों में लगभग ${amount} मिलने का अनुमान है।`, `ଆଗାମୀ ${days} ଦିନରେ ପ୍ରାୟ ${amount} ମିଳିବାର ଅନୁମାନ ଅଛି।`, `আগামী ${days} দিনে প্রায় ${amount} পাওয়ার সম্ভাবনা আছে।`));
    }
    case "buyer": {
      const b = read("buyer_profile", { name: route.buyer });
      if (!b.found || b.owes === undefined) break;
      const amount = inr(b.owes), paid = b.paid_invoices, n = b.invoices.length;
      return reply(say(`${b.buyer} owes ${amount}. ${paid} of ${n} ${n === 1 ? "invoice" : "invoices"} ${paid === 1 ? "is" : "are"} marked paid.`, `${b.buyer} पर ${amount} बकाया है। ${n} में से ${paid} बिल पूरे चुकाए हैं।`, `${b.buyer} ଙ୍କର ${amount} ବାକି ଅଛି। ${n}ଟି ବିଲ୍‌ରୁ ${paid}ଟି ସମ୍ପୂର୍ଣ୍ଣ ପୈଠ ହୋଇଛି।`, `${b.buyer}-এর কাছে ${amount} বাকি। ${n}টির মধ্যে ${paid}টি বিল পুরো মেটানো হয়েছে।`));
    }
    case "promises":
    case "disputes": {
      const promises = route.intent === "promises";
      const s = read("list_invoices", { status: promises ? "promised" : "disputed", buyer: null, limit: 3 });
      if (!("count" in s)) break;
      const count = (today.test(q) ? s.due_by_today : week.test(q) ? s.due_within_week : undefined) ?? s.count;
      const rows = s.invoices.slice(0, count);
      const label = promises ? say("Payment promises", "भुगतान के वादे", "ଦେୟ ଦେବାର ପ୍ରତିଶ୍ରୁତି", "টাকা দেওয়ার প্রতিশ্রুতি") : say("Open disputes", "खुले विवाद", "ଚାଲୁଥିବା ବିବାଦ", "চলতি বিবাদ");
      const details = rows.map((i) => promises ? [i.buyer, i.promise_date].filter(Boolean).join(" — ") : `${i.buyer} (${i.number}, ${inr(i.balance)})`);
      return reply(`${label} — ${count}. ${details.join(", ")}`.trim());
    }
    case "actions": {
      const s = read("next_actions");
      if (!s.waiting_for_owner) break;
      const labels: Record<string, string> = {
        voice_call: say("Call", "फ़ोन करें", "ଫୋନ୍ କରନ୍ତୁ", "ফোন করুন"),
        demand_letter: say("Review demand letter", "मांग पत्र देखें", "ଦାବିପତ୍ର ଦେଖନ୍ତୁ", "দাবিপত্র দেখুন"),
        odr_packet: say("Review filing packet", "दाखिल करने के कागज़ देखें", "ଦାଖଲ କାଗଜପତ୍ର ଦେଖନ୍ତୁ", "দাখিলের কাগজ দেখুন"),
        resolve_dispute: say("Review dispute", "विवाद देखें", "ବିବାଦ ଦେଖନ୍ତୁ", "বিবাদ দেখুন"),
      };
      const groups = new Map<string, string[]>();
      for (const item of s.waiting_for_owner) {
        const label = labels[item.action ?? ""] ?? say("Review", "देखें", "ଦେଖନ୍ତୁ", "দেখুন");
        const buyers = groups.get(label) ?? [];
        buyers.push(item.buyer);
        groups.set(label, buyers);
      }
      const tasks = Array.from(groups, ([label, buyers]) => {
        const n = buyers.length;
        const names = [...new Set(buyers)].slice(0, 3).join(", ");
        const count = say(`${n} ${n === 1 ? "invoice" : "invoices"}`, `${n} बिल`, `${n}ଟି ବିଲ୍`, `${n}টি বিল`);
        return `${label} (${count}) — ${names}.`;
      });
      if (!tasks.length) tasks.push(say("No owner tasks are waiting.", "आपका कोई काम बाकी नहीं है।", "ଆପଣଙ୍କର କୌଣସି କାମ ବାକି ନାହିଁ।", "আপনার কোনও কাজ বাকি নেই।"));
      const due = s.due_this_week.filter((a) => week.test(q) || (a.date && a.date <= snap.today)).length;
      const steps = week.test(q)
        ? say(`Follow-ups due within 7 days — ${due}.`, `अगले 7 दिनों के भीतर ${due} फ़ॉलो-अप बाकी हैं।`, `ଆଗାମୀ 7 ଦିନ ଭିତରେ ${due}ଟି ଫଲୋଅପ୍ ଅଛି।`, `আগামী 7 দিনের মধ্যে ${due}টি ফলো-আপ আছে।`)
        : say(`Follow-ups due now — ${due}.`, `अभी ${due} फ़ॉलो-अप बाकी हैं।`, `ଏବେ ${due}ଟି ଫଲୋଅପ୍ ବାକି ଅଛି।`, `এখন ${due}টি ফলো-আপ বাকি।`);
      return reply([...tasks, steps].join(" "));
    }
    case "unknownBuyer":
      return reply(say("I could not identify the buyer. Try the full name on the invoice.", "खरीदार की पहचान नहीं हो सकी। बिल पर लिखा पूरा नाम बताएँ।", "କ୍ରେତାଙ୍କୁ ଚିହ୍ନି ପାରିଲି ନାହିଁ। ବିଲ୍‌ରେ ଥିବା ପୂରା ନାମ କୁହନ୍ତୁ।", "ক্রেতাকে শনাক্ত করতে পারিনি। বিলে লেখা পুরো নাম বলুন।"));
    case "help":
      return reply(say("Ask about a buyer by name, unpaid invoices, interest, expected cash or today's tasks.", "खरीदार का नाम, बकाया, ब्याज, आने वाली रकम या आज के काम पूछें।", "କ୍ରେତାଙ୍କ ନାମ, ବାକି, ସୁଧ, ଆସିବାକୁ ଥିବା ଟଙ୍କା କିମ୍ବା ଆଜିର କାମ ବିଷୟରେ ପଚାରନ୍ତୁ।", "ক্রেতার নাম, বাকি, সুদ, আসন্ন পাওনা বা আজকের কাজ নিয়ে জিজ্ঞেস করুন।"));
  }
  return reply(say("That information is unavailable.", "यह जानकारी उपलब्ध नहीं है।", "ଏହି ତଥ୍ୟ ଉପଲବ୍ଧ ନାହିଁ।", "এই তথ্য পাওয়া যাচ্ছে না।"));
}
