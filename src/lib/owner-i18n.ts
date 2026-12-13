/** The owner's own screens in English, Hindi or Odia (the most-used labels only). */
export type OwnerLang = "en" | "hi" | "or";
export const OWNER_LANGS: { code: OwnerLang; name: string }[] = [
  { code: "en", name: "English" },
  { code: "hi", name: "हिन्दी" },
  { code: "or", name: "ଓଡ଼ିଆ" },
];

const en = {
  ledger: "Ledger",
  newInvoice: "New invoice",
  buyers: "Buyers",
  activity: "Activity",
  inbox: "Inbox",
  reports: "Reports",
  guardLab: "Guard lab",
  signOut: "Sign out",
  owed: "Owed to you",
  overdue: "Overdue",
  interest: "Interest built up (s.16)",
  recovered: "Recovered",
  aiCost: "AI cost per recovery",
  collectToday: "Collect today",
  collectNote: "Ranked by amount, days late, the buyer's record and deadlines. Steps with legal weight wait for you.",
  invoices: "Invoices",
  open: "Open",
  overdueTab: "Overdue",
  paid: "Paid",
  all: "All",
  language: "Language",
  runSteps: "Run due steps",
  speakSale: "Speak a new sale",
  briefing: "Today's briefing",
};

export type OwnerKey = keyof typeof en;

const hi: Record<OwnerKey, string> = {
  ledger: "बही-खाता",
  newInvoice: "नया बिल",
  buyers: "खरीदार",
  activity: "गतिविधि",
  inbox: "इनबॉक्स",
  reports: "रिपोर्ट",
  guardLab: "सुरक्षा लैब",
  signOut: "साइन आउट",
  owed: "आपको मिलना है",
  overdue: "बकाया (समय निकल गया)",
  interest: "जमा हुआ ब्याज (धारा 16)",
  recovered: "वसूल हुआ",
  aiCost: "हर वसूली पर AI खर्च",
  collectToday: "आज वसूली करें",
  collectNote: "रकम, देरी के दिन, खरीदार का रिकॉर्ड और समय-सीमा के हिसाब से क्रम। कानूनी कदम आपकी मंज़ूरी का इंतज़ार करते हैं।",
  invoices: "बिल",
  open: "खुले",
  overdueTab: "देरी वाले",
  paid: "चुकाए गए",
  all: "सभी",
  language: "भाषा",
  runSteps: "आज के कदम चलाएँ",
  speakSale: "नई बिक्री बोलें",
  briefing: "आज की जानकारी",
};

const or: Record<OwnerKey, string> = {
  ledger: "ଖାତା",
  newInvoice: "ନୂଆ ବିଲ୍",
  buyers: "କ୍ରେତା",
  activity: "କାର୍ଯ୍ୟକଳାପ",
  inbox: "ଇନବକ୍ସ",
  reports: "ରିପୋର୍ଟ",
  guardLab: "ସୁରକ୍ଷା ଲ୍ୟାବ୍",
  signOut: "ସାଇନ୍ ଆଉଟ୍",
  owed: "ଆପଣ ପାଇବାକୁ ଅଛି",
  overdue: "ଅଧିକ ଦିନ ବାକି",
  interest: "ଜମା ସୁଧ (ଧାରା 16)",
  recovered: "ଆଦାୟ ହେଲା",
  aiCost: "ପ୍ରତି ଆଦାୟରେ AI ଖର୍ଚ୍ଚ",
  collectToday: "ଆଜି ଆଦାୟ କରନ୍ତୁ",
  collectNote: "ରାଶି, ବିଳମ୍ବ ଦିନ, କ୍ରେତାଙ୍କ ରେକର୍ଡ ଓ ସମୟସୀମା ଅନୁସାରେ କ୍ରମ। ଆଇନଗତ ପଦକ୍ଷେପ ଆପଣଙ୍କ ଅନୁମତି ପାଇଁ ଅପେକ୍ଷା କରେ।",
  invoices: "ବିଲ୍",
  open: "ଖୋଲା",
  overdueTab: "ବିଳମ୍ବିତ",
  paid: "ଦିଆଯାଇଛି",
  all: "ସବୁ",
  language: "ଭାଷା",
  runSteps: "ଆଜିର ପଦକ୍ଷେପ ଚଳାନ୍ତୁ",
  speakSale: "ନୂଆ ବିକ୍ରି କୁହନ୍ତୁ",
  briefing: "ଆଜିର ସୂଚନା",
};

const DICT: Record<OwnerLang, Record<OwnerKey, string>> = { en, hi, or };

export function ownerText(lang: OwnerLang, key: OwnerKey): string {
  return (DICT[lang] ?? en)[key] ?? en[key];
}

export function ownerLangFromBusiness(lang?: string | null): OwnerLang {
  return lang === "od-IN" ? "or" : lang === "hi-IN" ? "hi" : "en";
}
