import type { Lang } from "./templates";

export function consentSentence(owner: string, language: Lang) {
  return {
    "en-IN": `I, ${owner}, agree that Bakaya may use my voice for payment reminders and calls to my buyers.`,
    "hi-IN": `मैं, ${owner}, सहमत हूँ कि बकाया मेरे खरीदारों को भुगतान की याद दिलाने और कॉल करने के लिए मेरी आवाज़ का उपयोग कर सकता है।`,
    "bn-IN": `আমি, ${owner}, সম্মতি দিচ্ছি যে বকেয়া আমার ক্রেতাদের পেমেন্টের কথা মনে করিয়ে দিতে এবং ফোন করতে আমার কণ্ঠস্বর ব্যবহার করতে পারে।`,
    "od-IN": `ମୁଁ, ${owner}, ସମ୍ମତି ଦେଉଛି ଯେ ବକାୟା ମୋ କ୍ରେତାଙ୍କୁ ଦେୟ ମନେ ପକାଇବା ଏବଂ ଫୋନ କରିବା ପାଇଁ ମୋ ସ୍ୱର ବ୍ୟବହାର କରିପାରିବ।`,
  }[language];
}

// Ignore punctuation and script variants of the product name only. Never accept
// missing names, partial sentences or added words (including a negation).
export function matchesConsent(transcript: string, sentence: string) {
  const normalize = (s: string) => s.normalize("NFC").toLowerCase()
    .replace(/बकाया|বকেয়া|ବକାୟା/gu, "bakaya").replace(/[\p{P}\p{Z}\s]/gu, "");
  return !!sentence && normalize(transcript) === normalize(sentence);
}

export const previewReminder: Partial<Record<Lang, string>> = {
  "en-IN": "Hello, this is an automated reminder from Bakaya. Please check your invoice and let us know when you can pay. Thank you.",
  "hi-IN": "नमस्ते, यह बकाया का स्वचालित संदेश है। कृपया अपना बिल देखें और बताएं कि आप भुगतान कब कर सकते हैं। धन्यवाद।",
  "bn-IN": "নমস্কার, এটি বকেয়ার স্বয়ংক্রিয় বার্তা। অনুগ্রহ করে আপনার বিল দেখে জানান কবে পেমেন্ট করতে পারবেন। ধন্যবাদ।",
};

export function isReminder(stage: string | null) {
  return !!stage && (["invoice_sent", "pre_due_reminder", "due_day_reminder", "firm_reminder"].includes(stage) || stage.startsWith("deadline:"));
}
