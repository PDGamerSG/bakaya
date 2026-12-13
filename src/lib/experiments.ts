/**
 * Reminder experiment. Each buyer is assigned one wording variant by a stable
 * hash of their id, so every reminder they get uses the same framing:
 * - control: the plain reminder
 * - owner_name: signed by the owner (Karlan et al., NBER w17952: repayment
 *   reminders worked when they named the loan officer)
 * - social_norm: "most of our buyers pay within N days", N from real data
 *   (Hallsworth et al., NBER w20007: norm letters raised tax payment)
 * - loss_frame: possible timing of the purchase deduction
 * The added line is fixed text with numbers written by code. Pure.
 */
import { FIRST_MSE_DEDUCTION_YEAR, taxReference } from "./legal-wording";
import type { Lang } from "./templates";

export const VARIANTS = ["control", "owner_name", "social_norm", "loss_frame"] as const;
export type Variant = (typeof VARIANTS)[number];

export function variantFor(buyerId: string): Variant {
  let h = 2166136261;
  for (let i = 0; i < buyerId.length; i++) h = Math.imul(h ^ buyerId.charCodeAt(i), 16777619) >>> 0;
  // Sandbox copies share a base id, so hash the part before the sandbox suffix for a stable demo.
  return VARIANTS[h % VARIANTS.length];
}

export function baseId(id: string): string {
  const m = id.match(/^(buy_[a-z]+)_[A-Za-z0-9]{6,}$/);
  return m ? m[1] : id;
}

type Ctx = { owner: string; supplier: string; normDays: number | null; taxCost: number | null; today?: string };
const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

const LINES: Record<Exclude<Variant, "control">, Record<Lang, (c: Ctx) => string | null>> = {
  owner_name: {
    "en-IN": (c) => `— ${c.owner}, ${c.supplier}`,
    "hi-IN": (c) => `— ${c.owner}, ${c.supplier}`,
    "od-IN": (c) => `— ${c.owner}, ${c.supplier}`,
    "bn-IN": (c) => `— ${c.owner}, ${c.supplier}`,
  },
  social_norm: {
    "en-IN": (c) => (c.normDays === null ? null : `Most of our buyers pay within ${c.normDays} days of the due date.`),
    "hi-IN": (c) => (c.normDays === null ? null : `हमारे ज़्यादातर खरीदार तारीख के ${c.normDays} दिन के भीतर भुगतान कर देते हैं।`),
    "od-IN": (c) => (c.normDays === null ? null : `ଆମର ଅଧିକାଂଶ କ୍ରେତା ତାରିଖର ${c.normDays} ଦିନ ଭିତରେ ଦେୟ କରନ୍ତି।`),
    "bn-IN": (c) => (c.normDays === null ? null : `আমাদের বেশিরভাগ ক্রেতা শেষ তারিখের ${c.normDays} দিনের মধ্যে পেমেন্ট করেন।`),
  },
  loss_frame: {
    "en-IN": (c) => c.taxCost ? `Late payment under MSMED s.15 may defer an eligible deduction to the year of actual payment. Illustrative tax timing effect: ${inr(c.taxCost)}.` : null,
    "hi-IN": (c) => c.taxCost ? `धारा 15 के बाद भुगतान पर पात्र कटौती वास्तविक भुगतान के वर्ष तक टल सकती है। कर के समय पर अनुमानित असर ${inr(c.taxCost)}।` : null,
    "od-IN": (c) => c.taxCost ? `ଧାରା 15 ର ସମୟସୀମା ପରେ ଯୋଗ୍ୟ କଟୌତି ପ୍ରକୃତ ଦେୟ ବର୍ଷକୁ ଘୁଞ୍ଚିପାରେ। କର ଦେବା ସମୟ ଉପରେ ଆନୁମାନିକ ପ୍ରଭାବ ${inr(c.taxCost)}।` : null,
    "bn-IN": (c) => c.taxCost ? `ধারা 15-এর সময়সীমা পেরোলে প্রাপ্য ছাড় প্রকৃত অর্থপ্রদানের বছর পর্যন্ত পিছোতে পারে। কর দেওয়ার সময়ের উপর আনুমানিক প্রভাব ${inr(c.taxCost)}।` : null,
  },
};

export function variantLine(v: Variant, lang: Lang, c: Ctx): { line: string; english: string } | null {
  if (v === "control" || (v === "loss_frame" && c.today && c.today < FIRST_MSE_DEDUCTION_YEAR)) return null;
  const line = (LINES[v][lang] ?? LINES[v]["en-IN"])(c);
  const english = LINES[v]["en-IN"](c);
  // Historical imports can lack a tax year. Never guess one from the wall clock.
  const ref = v === "loss_frame" && c.today ? ` (${taxReference(c.today)})` : "";
  return line && english ? { line: line + ref, english: english + ref } : null;
}

/** Typical days from due date to payment, over paid invoices (median, rounded up to a whole week). */
export function normDays(paid: { due_date: string; paid_at: string | null }[]): number | null {
  const d = paid.filter((p) => p.paid_at).map((p) => Math.max(0, Math.round((Date.parse(`${p.paid_at!.slice(0, 10)}T00:00:00Z`) - Date.parse(`${p.due_date}T00:00:00Z`)) / 86_400_000))).sort((a, b) => a - b);
  if (!d.length) return null;
  const med = d[Math.floor((d.length - 1) / 2)];
  return Math.max(7, Math.ceil(med / 7) * 7);
}

export type Exposure = { variant: Variant; buyer_id: string; sent_on: string; paid_on: string | null; replied_on: string | null };

const within = (a: string, b: string | null, n: number) => b !== null && b >= a && Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`) <= n * 86_400_000;

/** Paid within 7 days and replied within 7 days of a reminder, per variant. */
export function experimentResults(rows: Exposure[]) {
  return VARIANTS.map((v) => {
    const r = rows.filter((x) => x.variant === v);
    const paid = r.filter((x) => within(x.sent_on, x.paid_on, 7)).length;
    const replied = r.filter((x) => within(x.sent_on, x.replied_on, 7)).length;
    return { variant: v, buyers: new Set(r.map((x) => x.buyer_id)).size, reminders: r.length, paid_within_7d: paid, replied_within_7d: replied, paid_rate: r.length ? Math.round((paid / r.length) * 100) / 100 : null };
  });
}
