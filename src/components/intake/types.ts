export type LangCode = "od-IN" | "hi-IN" | "bn-IN" | "en-IN";

export const LANG_OPTIONS: { code: LangCode; name: string; attr: string }[] = [
  { code: "od-IN", name: "Odia", attr: "or" },
  { code: "hi-IN", name: "Hindi", attr: "hi" },
  { code: "bn-IN", name: "Bengali", attr: "bn" },
  { code: "en-IN", name: "English", attr: "en" },
];

export const langAttr = (c?: string | null) => LANG_OPTIONS.find((l) => l.code === c)?.attr ?? "en";

export const GST_RATES = [0, 5, 12, 18, 28] as const;

export type Buyer = {
  credit_days: number | null;
  id: string;
  name: string;
  contact_name: string | null;
  phone: string | null;
  gstin: string | null;
  address: string | null;
  language: string | null;
};

export type DraftItem = { description: string; qty: number; unit: string; rate: number; amount?: number };

export type Draft = {
  buyer_id: string | null;
  new_buyer: { name: string | null; contact_name: string | null; language: LangCode | null } | null;
  items: DraftItem[];
  gst_rate: number;
  subtotal: number;
  gst_amount: number;
  total: number;
  acceptance_date: string;
  agreed_due_date: string | null;
  due_date: string;
  due_rule: string;
  doc_type: "tax_invoice" | "bill_of_supply";
};

export type SecondOpinion = {
  model: string;
  agreement: number;
  badge: "high" | "check" | "low";
  mismatches: string[];
} | null;

export type ExtractResponse = {
  draft: Draft;
  issues: string[];
  clarifying_question: string | null;
  second_opinion?: SecondOpinion;
};

export type TranscribeResponse = { transcript: string; language: string | null; confidence: number | null; provider: string };

/** Where the sale description came from, kept for the invoice record. */
export type Source = { kind: "voice" | "photo" | "typed"; transcript: string | null; language: string | null };
