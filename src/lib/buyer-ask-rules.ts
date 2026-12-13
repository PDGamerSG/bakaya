/**
 * Answers a buyer's question about one bill, asked by voice or text on the pay
 * page. Rules pick the topic; code fills every amount and date from the same
 * public figures the page shows. No model writes a number.
 */
export type AskTopic = "interest" | "discount" | "pay_how" | "due" | "paid" | "balance" | "unknown";
export type AskLang = "en-IN" | "hi-IN" | "od-IN" | "bn-IN";

export type AskFacts = {
  number: string;
  supplier: string;
  status: string;
  balance: number;
  total_due_now: number;
  interest_so_far: number;
  amount_paid: number;
  due_date: string;
  upi_id: string | null;
  early_discount: { pct: number; pay_by: string; pay_amount: number } | null;
  dispute_open: boolean;
};

// Checked in this order, so "kitna byaj" is about interest, not the balance.
const TOPICS: [AskTopic, RegExp][] = [
  ["interest", /interest|by[a]+j|sood|ब्याज|सूद|ସୁଧ|সুদ/i],
  ["discount", /discount|chh?oot|छूट|ରିହାତି|ছাড়/i],
  ["pay_how", /\bupi\b|\bqr\b|how (do|can|to) i pay|kaise|account|bank|कैसे|କିପରି|কিভাবে|কীভাবে/i],
  ["due", /\bdue\b|last date|\bkab\b|date|deadline|तारीख|कब|ତାରିଖ|କେବେ|তারিখ|কবে/i],
  ["paid", /already paid|de diya|bhej diya|paid|receipt|received|जमा|दे दिया|भेज दिया|ଦେଇସାରିଛି|ପଇଠ|দিয়েছি|পাঠিয়েছি/i],
  ["balance", /how much|\bowe\b|balance|outstanding|amount|kitna|baa?ki|bakaya|कितना|बाकी|बकाया|କେତେ|ବାକି|କେତେ ଟଙ୍କା|কত|বাকি/i],
];

export function askTopic(question: string): AskTopic {
  const q = question.trim();
  if (!q) return "unknown";
  return TOPICS.find(([, re]) => re.test(q))?.[0] ?? "unknown";
}

const LOCALE: Record<AskLang, string> = { "en-IN": "en-IN", "hi-IN": "hi-IN", "od-IN": "or-IN", "bn-IN": "bn-IN" };

export function askLang(lang: string | null | undefined): AskLang {
  return lang === "hi-IN" || lang === "od-IN" || lang === "bn-IN" ? lang : "en-IN";
}

const rupees = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const day = (iso: string, lang: AskLang) => {
  try {
    return new Date(`${iso}T00:00:00Z`).toLocaleDateString(LOCALE[lang], { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  } catch {
    return iso;
  }
};

type Words = Record<AskTopic | "settled", (f: AskFacts, d: (iso: string) => string) => string>;

const WORDS: Record<AskLang, Words> = {
  "en-IN": {
    settled: (f) => `Invoice ${f.number} is fully paid. Thank you. Nothing is due.`,
    balance: (f, d) => `${rupees(f.balance)} is still due on invoice ${f.number}, due on ${d(f.due_date)}.`,
    due: (f, d) => `Invoice ${f.number} is due on ${d(f.due_date)}. ${rupees(f.balance)} is left to pay.`,
    interest: (f) => f.interest_so_far > 0
      ? `Interest so far is ${rupees(f.interest_so_far)} under section 16 of the MSMED Act, because the bill is past its due date. With it, ${rupees(f.total_due_now)} is due today.`
      : `No interest yet. It starts only if the bill is paid after the due date.`,
    discount: (f, d) => f.early_discount
      ? `Pay ${rupees(f.early_discount.pay_amount)} by ${d(f.early_discount.pay_by)} and get ${f.early_discount.pct}% off.`
      : `There is no early-payment discount on this bill right now.`,
    pay_how: (f) => `Pay ${rupees(f.balance)} by UPI${f.upi_id ? ` to ${f.upi_id}` : ""}, scan the QR code, or use the pay button on this page.`,
    paid: (f) => f.amount_paid > 0
      ? `${f.supplier} has recorded ${rupees(f.amount_paid)} received. ${rupees(f.balance)} is still due. If you paid more, share the UTR on WhatsApp.`
      : `No payment is recorded yet. If you have paid, share the UTR on WhatsApp so ${f.supplier} can match it.`,
    unknown: (f, d) => `${rupees(f.balance)} is due on invoice ${f.number}, due on ${d(f.due_date)}. For anything else, reply on WhatsApp or raise a dispute below.`,
  },
  "hi-IN": {
    settled: (f) => `बिल ${f.number} का पूरा भुगतान हो चुका है। धन्यवाद, अब कुछ बाकी नहीं है।`,
    balance: (f, d) => `बिल ${f.number} पर ${rupees(f.balance)} बाकी है, देय तारीख ${d(f.due_date)} है।`,
    due: (f, d) => `बिल ${f.number} की देय तारीख ${d(f.due_date)} है। ${rupees(f.balance)} देना बाकी है।`,
    interest: (f) => f.interest_so_far > 0
      ? `देय तारीख निकल चुकी है, इसलिए MSMED कानून की धारा 16 के तहत अब तक ${rupees(f.interest_so_far)} ब्याज बना है। ब्याज मिलाकर आज ${rupees(f.total_due_now)} देय है।`
      : `अभी कोई ब्याज नहीं है। ब्याज तभी लगता है जब भुगतान देय तारीख के बाद हो।`,
    discount: (f, d) => f.early_discount
      ? `${d(f.early_discount.pay_by)} तक ${rupees(f.early_discount.pay_amount)} दें और ${f.early_discount.pct}% छूट पाएं।`
      : `इस बिल पर अभी जल्दी भुगतान की कोई छूट नहीं है।`,
    pay_how: (f) => `${rupees(f.balance)} UPI से${f.upi_id ? ` ${f.upi_id} पर` : ""} भेजें, QR कोड स्कैन करें, या इसी पेज पर भुगतान बटन दबाएं।`,
    paid: (f) => f.amount_paid > 0
      ? `${f.supplier} के पास ${rupees(f.amount_paid)} की प्राप्ति दर्ज है। ${rupees(f.balance)} अभी बाकी है। ज़्यादा भेजा है तो WhatsApp पर UTR भेजें।`
      : `अभी कोई भुगतान दर्ज नहीं है। अगर भेज दिया है तो WhatsApp पर UTR भेजें ताकि ${f.supplier} मिलान कर सकें।`,
    unknown: (f, d) => `बिल ${f.number} पर ${rupees(f.balance)} बाकी है, देय तारीख ${d(f.due_date)}। बाकी किसी बात के लिए WhatsApp पर जवाब दें या नीचे विवाद दर्ज करें।`,
  },
  "od-IN": {
    settled: (f) => `ବିଲ୍ ${f.number} ର ପୂରା ଦେୟ ହୋଇସାରିଛି। ଧନ୍ୟବାଦ, ଆଉ କିଛି ବାକି ନାହିଁ।`,
    balance: (f, d) => `ବିଲ୍ ${f.number} ରେ ${rupees(f.balance)} ବାକି ଅଛି, ଦେୟ ତାରିଖ ${d(f.due_date)}।`,
    due: (f, d) => `ବିଲ୍ ${f.number} ର ଦେୟ ତାରିଖ ${d(f.due_date)}। ${rupees(f.balance)} ଦେବା ବାକି ଅଛି।`,
    interest: (f) => f.interest_so_far > 0
      ? `ଦେୟ ତାରିଖ ପାର ହୋଇଯାଇଛି, ତେଣୁ MSMED ଆଇନର ଧାରା 16 ଅନୁସାରେ ଏପର୍ଯ୍ୟନ୍ତ ${rupees(f.interest_so_far)} ସୁଧ ହୋଇଛି। ସୁଧ ସହ ଆଜି ${rupees(f.total_due_now)} ଦେୟ।`
      : `ଏବେ କୌଣସି ସୁଧ ନାହିଁ। ଦେୟ ତାରିଖ ପରେ ଦେଲେ ହିଁ ସୁଧ ଲାଗେ।`,
    discount: (f, d) => f.early_discount
      ? `${d(f.early_discount.pay_by)} ସୁଦ୍ଧା ${rupees(f.early_discount.pay_amount)} ଦିଅନ୍ତୁ ଓ ${f.early_discount.pct}% ରିହାତି ପାଆନ୍ତୁ।`
      : `ଏହି ବିଲ୍ ରେ ଏବେ ଶୀଘ୍ର ଦେୟ ପାଇଁ କୌଣସି ରିହାତି ନାହିଁ।`,
    pay_how: (f) => `${rupees(f.balance)} UPI ରେ${f.upi_id ? ` ${f.upi_id} କୁ` : ""} ପଠାନ୍ତୁ, QR କୋଡ୍ ସ୍କାନ୍ କରନ୍ତୁ, କିମ୍ବା ଏହି ପୃଷ୍ଠାର ଦେୟ ବଟନ୍ ଦବାନ୍ତୁ।`,
    paid: (f) => f.amount_paid > 0
      ? `${f.supplier} ${rupees(f.amount_paid)} ପାଇଥିବା ଲେଖିଛନ୍ତି। ${rupees(f.balance)} ଏବେ ବି ବାକି। ଅଧିକ ଦେଇଥିଲେ WhatsApp ରେ UTR ପଠାନ୍ତୁ।`
      : `ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ଦେୟ ଲେଖା ହୋଇନାହିଁ। ଦେଇଥିଲେ WhatsApp ରେ UTR ପଠାନ୍ତୁ।`,
    unknown: (f, d) => `ବିଲ୍ ${f.number} ରେ ${rupees(f.balance)} ବାକି, ଦେୟ ତାରିଖ ${d(f.due_date)}। ଅନ୍ୟ କଥା ପାଇଁ WhatsApp ରେ ଉତ୍ତର ଦିଅନ୍ତୁ କିମ୍ବା ତଳେ ଅଭିଯୋଗ କରନ୍ତୁ।`,
  },
  "bn-IN": {
    settled: (f) => `বিল ${f.number} সম্পূর্ণ পরিশোধ হয়েছে। ধন্যবাদ, আর কিছু বাকি নেই।`,
    balance: (f, d) => `বিল ${f.number}-এ ${rupees(f.balance)} বাকি আছে, শেষ তারিখ ${d(f.due_date)}।`,
    due: (f, d) => `বিল ${f.number}-এর শেষ তারিখ ${d(f.due_date)}। ${rupees(f.balance)} দেওয়া বাকি।`,
    interest: (f) => f.interest_so_far > 0
      ? `শেষ তারিখ পেরিয়ে গেছে, তাই MSMED আইনের ধারা 16 অনুযায়ী এখন পর্যন্ত ${rupees(f.interest_so_far)} সুদ হয়েছে। সুদসহ আজ ${rupees(f.total_due_now)} দেয়।`
      : `এখনও কোনো সুদ নেই। শেষ তারিখের পরে দিলে তবেই সুদ লাগে।`,
    discount: (f, d) => f.early_discount
      ? `${d(f.early_discount.pay_by)}-এর মধ্যে ${rupees(f.early_discount.pay_amount)} দিন, ${f.early_discount.pct}% ছাড় পাবেন।`
      : `এই বিলে এখন আগাম পেমেন্টের কোনো ছাড় নেই।`,
    pay_how: (f) => `${rupees(f.balance)} UPI-তে${f.upi_id ? ` ${f.upi_id}-এ` : ""} পাঠান, QR কোড স্ক্যান করুন, বা এই পাতার পেমেন্ট বোতাম টিপুন।`,
    paid: (f) => f.amount_paid > 0
      ? `${f.supplier} ${rupees(f.amount_paid)} পাওয়া লিখেছেন। ${rupees(f.balance)} এখনও বাকি। বেশি পাঠালে WhatsApp-এ UTR দিন।`
      : `এখনও কোনো পেমেন্ট লেখা হয়নি। পাঠিয়ে থাকলে WhatsApp-এ UTR দিন।`,
    unknown: (f, d) => `বিল ${f.number}-এ ${rupees(f.balance)} বাকি, শেষ তারিখ ${d(f.due_date)}। অন্য কিছুর জন্য WhatsApp-এ উত্তর দিন বা নিচে অভিযোগ জানান।`,
  },
};

export function askAnswer(question: string, facts: AskFacts, lang: string | null | undefined) {
  const l = askLang(lang);
  const topic = askTopic(question);
  const words = WORDS[l];
  const d = (iso: string) => day(iso, l);
  const settled = facts.status === "paid" || facts.balance <= 0;
  const answer = settled && topic !== "paid" ? words.settled(facts, d) : words[topic](facts, d);
  return { topic, answer, language: l };
}
