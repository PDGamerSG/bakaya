/**
 * Request body schemas, shared by the route handlers (validation) and the
 * OpenAPI document (lib/openapi.ts), so the published contract cannot drift
 * from what the server accepts. Route files may not export extra names in
 * Next.js, so the schemas live here.
 */
import { z } from "zod";
import { referencePattern } from "./portal-rules";
import { filters } from "./activity";

export const DEMO_BUSINESSES = ["biz_utkal", "biz_kalinga", "biz_gopalpur", "biz_chilika"] as const;

export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("YYYY-MM-DD");
export const language = z.enum(["hi-IN", "od-IN", "bn-IN", "en-IN"]);
export const voiceProvider = z.enum(["sarvam", "gnani"]);

export const ClusterConsentBody = z.strictObject({ share: z.boolean() });

export const SessionBody = z.object({ business_id: z.enum(DEMO_BUSINESSES) });

export const ActivityQuery = z.object({
  kind: z.enum(filters).optional(),
  since: z.union([z.iso.datetime({ offset: true }), z.iso.date()]).optional(),
  limit: z.coerce.number().int().min(1).max(250).default(50),
  offset: z.coerce.number().int().min(0).max(2147483647).default(0),
  buyer: z.string().min(1).optional(),
});

export const ClockBody = z.object({
  advance_days: z.number().int().min(-365).max(365).optional(),
  reset: z.boolean().optional(),
});

export const BuyerBody = z.object({
  name: z.string().min(2).max(200),
  contact_name: z.string().max(120).nullish(),
  phone: z.string().max(30).nullish(),
  email: z.string().email().max(200).nullish(),
  address: z.string().max(400).nullish(),
  gstin: z.string().max(15).nullish(),
  language: language.nullish(),
});

export const InvoiceBody = z
  .object({
    buyer_id: z.string().nullish(),
    new_buyer: z
      .object({
        name: z.string().min(2).max(200),
        contact_name: z.string().max(120).nullish(),
        phone: z.string().max(30).nullish(),
        gstin: z.string().max(15).nullish(),
        address: z.string().max(400).nullish(),
        language: language.nullish(),
      })
      .nullish(),
    items: z
      .array(z.object({ description: z.string().min(1).max(200), qty: z.number().positive().max(1e7), unit: z.string().max(20).default("pcs"), rate: z.number().min(0).max(1e9) }))
      .min(1)
      .max(50),
    gst_rate: z.union([z.literal(0), z.literal(5), z.literal(12), z.literal(18), z.literal(28)]).default(0),
    acceptance_date: isoDate,
    agreed_due_date: isoDate.nullish(),
    source: z.enum(["voice", "manual"]).default("manual"),
    transcript: z.string().max(4000).nullish(),
    language: z.string().max(10).nullish(),
  })
  .refine((v) => v.buyer_id || v.new_buyer, { message: "buyer_id or new_buyer is required" });

export const ExtractBody = z.object({ transcript: z.string().min(3).max(4000), language: z.string().max(10).nullish() });

export const EinvoiceBody = z.object({ qr_text: z.string().min(1).max(4000) });

export const ReplyBody = z.object({ text: z.string().min(1).max(1000) });

export const CallStartBody = z.object({ provider: voiceProvider.optional() });

export const LetterEditBody = z.object({ letter_id: z.string(), body: z.string().min(50).max(20000) });

export const LetterApproveBody = z.object({ letter_id: z.string() });

export const PaidBody = z.object({
  amount: z.number().positive().max(1e10).nullish(),
  tds: z.object({ amount: z.number().positive().max(1e9), kind: z.enum(["goods", "contract", "contract2", "gst"]) }).nullish(),
});

export const PlanBody = z.object({ instalments: z.array(z.object({ amount: z.number().positive(), date: isoDate })).min(1).max(6) });

export const VoiceForm = z.object({ language });

export const TtsBody = z.object({
  text: z.string().min(1).max(1500),
  language: z.enum([...language.options, "gu-IN", "kn-IN", "ml-IN", "mr-IN", "pa-IN", "ta-IN", "te-IN"]),
  provider: voiceProvider.optional(),
  use_clone: z.boolean().optional(),
  invoice_id: z.string().nullish(),
});

export const PayBody = z.object({ amount: z.number().positive().optional(), accept_offer: z.boolean().optional(), take_discount: z.boolean().optional() });

export const OptInBody = z.object({ consent: z.boolean() });

export const StatementResponseBody = z.object({
  action: z.enum(["confirm", "dispute"]),
  name: z.string().min(2).max(120),
  note: z.string().max(1000).nullish(),
});

export const AskBody = z.object({
  question: z.string().min(2).max(500),
  language: language.nullish(),
  speak: z.boolean().default(false),
  provider: voiceProvider.optional(),
});

export const disputeCategory = z.enum(["quality", "short_supply", "price_mismatch", "not_received", "duplicate_invoice", "other"]);

export const BuyerDisputeBody = z.object({ category: disputeCategory, reason: z.string().min(5).max(1000) });

export const OwnerDisputeBody = z.discriminatedUnion("action", [
  z.object({ action: z.literal("open"), category: disputeCategory.optional(), reason: z.string().min(2).max(1000) }),
  z.object({ action: z.literal("resume"), note: z.string().max(1000).nullish() }),
  z.object({ action: z.literal("withdrawn"), note: z.string().max(1000).nullish() }),
  z.object({ action: z.literal("escalate"), note: z.string().max(1000).nullish() }),
  z.object({ action: z.literal("credit_note"), amount: z.number().positive().max(1e10), note: z.string().max(1000).nullish() }),
]);

export const OfferBody = z.union([z.object({ option: z.enum(["fast", "middle"]) }), z.object({ action: z.literal("withdraw") })]);

export const ImportBody = z.object({ csv: z.string().min(10).max(500_000), dry_run: z.boolean().default(true) });

export const ReconcilePreviewBody = z.object({ csv: z.string().min(1).max(2_000_000) });

export const ReconcileApplyBody = z.object({
  matches: z.array(z.object({
    invoice_id: z.string().min(1).max(100),
    amount: z.number().positive().multipleOf(0.01).max(Number.MAX_SAFE_INTEGER / 100),
    date: z.iso.date(),
    reference: z.string().trim().min(1).max(200),
    tds: z.object({ amount: z.number().positive().max(1e9), kind: z.enum(["goods", "contract", "contract2", "gst"]) }).nullish(),
  })).min(1).max(200),
});

export const PortalPayBody = z.object({ invoices: z.array(z.string().max(40)).min(1).max(50).nullish() });
const portalInvoiceId = z.string().min(1).max(100);
export const PortalPromiseBody = z.object({
  invoice_ids: z.array(portalInvoiceId).min(1).max(50).refine((ids) => new Set(ids).size === ids.length, "Choose each invoice once"),
  date: z.iso.date(),
});
export const PortalRemittanceBody = z.object({
  invoice_id: portalInvoiceId,
  reference: z.string().trim().min(6).max(64).regex(referencePattern),
  amount: z.number().positive().multipleOf(0.01).max(Number.MAX_SAFE_INTEGER / 100),
  date: z.iso.date(),
});
export const PortalLinkBody = z.object({ rotate: z.boolean().default(false) });

export const DemoStartBody = z.object({ template: z.enum(DEMO_BUSINESSES).default("biz_utkal") });

export const NegotiationBody = z.object({
  max_instalments: z.number().int().min(1).max(6),
  latest_days: z.number().int().min(7).max(180),
  min_today_pct: z.number().int().min(0).max(100),
  early_discount_pct: z.number().min(0).max(3).default(0),
  early_days: z.number().int().min(1).max(30).default(10),
});

const optDate = isoDate.nullish();
export const OdrCaseBody = z.object({
  filed_on: isoDate.optional(),
  mediation_ended_on: optDate,
  settled_on: optDate,
  arbitration_referred_on: optDate,
  pleadings_completed_on: optDate,
  award_on: optDate,
  award_amount: z.number().positive().max(1e11).nullish(),
  challenged_on: optDate,
});

export const LabRunBody = z.object({ ids: z.array(z.string().max(40)).min(1).max(20).nullish() });

export const TryBody = z.object({
  transcript: z.string().trim().min(3).max(400),
  language: z.enum(["hi-IN", "od-IN", "bn-IN", "en-IN"]).nullish(),
});

export const TallyQuery = z.object({ from: z.iso.date(), to: z.iso.date() })
  .refine(({ from, to }) => from <= to, { message: "The end date must be on or after the start date.", path: ["to"] });

export const Msme1Query = z.object({
  period: z.string().regex(/^[1-9]\d{3}-H[12]$/, "Use a half-year such as 2026-H1 or 2026-H2.")
    .refine((period) => period !== "9999-H2", "The period must end within a four-digit year.").optional(),
  format: z.enum(["html", "csv"]).optional(),
});

const creditAmount = z.number().nonnegative().multipleOf(0.01).max(Number.MAX_SAFE_INTEGER / 100);

export const CreditTermsBody = z.object({
  credit_limit: creditAmount.nullable(),
  credit_days: z.number().int().min(0).max(45, "Agreed credit cannot exceed 45 days from acceptance under MSMED Act s.15.").nullable(),
});

export const CreditQuery = z.object({
  amount: z.string().regex(/^\d+(?:\.\d{1,2})?$/, "Enter a non-negative amount with up to two decimal places.")
    .transform(Number).pipe(creditAmount).default(0),
});

export const Gstr1Query = z.object({
  period: z.string().regex(/^[1-9]\d{3}-(0[1-9]|1[0-2])$/, "Use a month such as 2026-11."),
  format: z.enum(["json", "csv"]).default("json"),
});

export const OwnerChatBody = z.object({
  text: z.string().trim().min(1).max(600),
  language: z.enum(["hi-IN", "od-IN", "bn-IN", "en-IN"]).nullish(),
});

export const CaLinkBody = z.object({ action: z.enum(["create", "revoke"]) });
export const CaNoteBody = z.object({ text: z.string().trim().min(2).max(1000) });

export const MandateBody = z.object({ action: z.enum(["create", "revoke"]) });

export const UdyamDateBody = z.object({ registered_on: z.iso.date() });

export const SupplyKindBody = z.object({ kind: z.enum(["goods", "services", "works_contract"]) });

export const RetentionBody = z.object({
  percent: z.number().positive().max(20),
  release_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  note: z.string().max(300).nullish(),
});
