import { json, publicRoute } from "@/lib/api";
import { claudeEnabled, gatewayName, MODELS } from "@/lib/claude";
import { BANK_RATE_AS_OF, BANK_RATE_PCT, BANK_RATE_SOURCE } from "@/lib/legal";
import { LADDER } from "@/lib/ladder";
import { CALL_POLICY } from "@/lib/calls";
import { LANGS } from "@/lib/templates";
import { gnaniEnabled, sarvamEnabled } from "@/lib/voice";
import { cloneEnabled, gnaniLlmQuotaOk, gnaniRetryAt, gnaniUp } from "@/lib/gnani";
import { sarvamLlmEnabled, sarvamLlmModel } from "@/lib/sarvam";
import { evonEnabled } from "@/lib/evon";
import { featherlessEnabled } from "@/lib/featherless";
import { razorpayEnabled } from "@/lib/razorpay";
import { TEMPLATE_FOR, whatsappEnabled } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

/** What is switched on, for the UI and for judges. Never returns secrets. */
export const GET = publicRoute(async () =>
  json({
    providers: {
      claude: claudeEnabled(),
      llm_gateway: gatewayName(),
      sarvam: sarvamEnabled(),
      gnani: gnaniEnabled(),
      gnani_stt: gnaniEnabled(),
      gnani_tts: gnaniEnabled(),
      gnani_llm: evonEnabled(),
      gnani_voice_clone: cloneEnabled(),
      sarvam_llm: sarvamLlmEnabled(),
      featherless: featherlessEnabled(),
      razorpay: razorpayEnabled(),
      whatsapp: whatsappEnabled(),
    },
    models: { ...MODELS, backup_llm: sarvamLlmEnabled() ? sarvamLlmModel() : null },
    // What answers when a provider fails. Each step is skipped when it is not configured.
    fallbacks: {
      gnani_up: gnaniEnabled() ? gnaniUp() : null,
      gnani_retry_at: gnaniRetryAt(),
      gnani_llm_quota_ok: gnaniEnabled() ? gnaniLlmQuotaOk() : null,
      speech_to_text: ["gnani", "sarvam"],
      text_to_speech: ["gnani", "sarvam", "text without audio"],
      structured_text: ["claude", "gnani evon", "sarvam", "rules and templates"],
    },
    languages: LANGS,
    ladder: LADDER.map((l) => ({ stage: l.stage, offset_days_from_due: Number.isNaN(l.offset) ? null : l.offset, label: l.label, kind: l.kind })),
    legal: {
      bank_rate_pct: BANK_RATE_PCT,
      bank_rate_as_of: BANK_RATE_AS_OF,
      bank_rate_source: BANK_RATE_SOURCE,
      statutory_rate_pct: 3 * BANK_RATE_PCT,
      max_credit_days: 45,
      default_credit_days: 15,
    },
    call_policy: CALL_POLICY,
    whatsapp_policy: {
      sender: "supplier's own WhatsApp Business number",
      category: "UTILITY templates from Meta's Template Library (PAYMENTS)",
      templates: TEMPLATE_FOR,
      requires_opt_in: true,
      stop_withdraws_opt_in: true,
      start_gives_opt_in: true,
      inbound_webhook: Boolean(process.env.WHATSAPP_APP_SECRET),
      note: "Meta's Business Messaging Policy prohibits debt collection as a business type; Bakaya sends only the supplier's own invoice and payment reminders.",
    },
    simulated: [
      "Elapsed days run on a demo clock (POST /api/clock).",
      "Buyer WhatsApp messages are stored and shown, not delivered.",
      "The buyer call runs in the browser; production needs an approved Indian business number.",
      "Payments are test mode; no money moves.",
      "ODR portal filing: the packet is generated; nothing is submitted.",
      "GSTIN and Udyam numbers get format checks only.",
    ],
  }),
);
