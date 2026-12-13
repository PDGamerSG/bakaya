"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  BadgeIndianRupee,
  BarChart3,
  Camera,
  CircleCheck,
  FileSpreadsheet,
  FileText,
  Gavel,
  Handshake,
  Layers,
  MessageCircle,
  Mic,
  Percent,
  PhoneCall,
  Scale,
  ShieldAlert,
  Sparkles,
  Timer,
  Users,
  AudioLines,
  Banknote,
  Building2,
  Calculator,
  ListChecks,
  MessagesSquare,
  Receipt,
  UserRound,
  HandCoins,
  Lock,
  Voicemail,
} from "lucide-react";

/**
 * Everything Bakaya does, grouped by the owner's job. Each card says what
 * happens and where to see it in the demo. Kept to facts the product does today.
 */
const GROUPS = [
  {
    title: "Capture",
    blurb: "Get every sale on the books without typing.",
    items: [
      { icon: Mic, name: "Voice note to GST invoice", body: "Speak the sale in Odia, Hindi, Bengali or English. The legal due date is set for you." },
      { icon: Camera, name: "Photo of a handwritten bill", body: "Snap the bill book page; Bakaya reads it into an invoice you confirm." },
      { icon: FileSpreadsheet, name: "Bring your Tally ledger", body: "Import unpaid invoices from CSV or Tally. Preview due dates and interest first." },
      { icon: MessagesSquare, name: "Tell Bakaya on WhatsApp", body: "Send a voice note or a line of text; get an invoice card back and confirm with HAAN. Ask questions the same way." },
      { icon: HandCoins, name: "“Paisa mila” by voice", body: <>Say “<span lang="hi-Latn" translate="no">Kalinga ne aaj 20 hazaar cash diya</span>” (Kalinga paid ₹20,000 cash today). Bakaya splits it across that buyer&apos;s oldest invoices and records it when you say <span lang="hi-Latn" translate="no">HAAN</span>.</> },
    ],
  },
  {
    title: "Chase",
    blurb: "Polite first, firm on time, never spammy.",
    items: [
      { icon: MessageCircle, name: "Reminders in the buyer's language", body: "Before the due date, on it, and a firm one citing s.15–16 with interest so far. One message per buyer, not a burst." },
      { icon: Timer, name: "Nudges on the buyer's deadlines", body: "MSME-1 reporting, the GST 180-day credit reversal and the tax-year end, each with what delay costs the buyer." },
      { icon: ListChecks, name: "Collect today", body: "A ranked list of who to chase first, with the reason: amount, days late, the buyer's record, deadlines." },
      { icon: BarChart3, name: "Which reminder works", body: "Each buyer gets one wording from field experiments; see who pays within 7 days." },
    ],
  },
  {
    title: "Talk",
    blurb: "A voice agent that knows the law and your limits.",
    items: [
      { icon: PhoneCall, name: "AI call, paid on the call", body: "The agent says it is automated, asks for a date, sends the pay link mid-call and thanks the buyer when the money lands." },
      { icon: Handshake, name: "Negotiates inside your limits", body: "Needs time? It offers instalments within the parts, dates and minimum you set. The buyer's yes makes it binding." },
      { icon: Sparkles, name: "Ask Bakaya", body: "Ask “who owes me most?” in Odia and hear the answer from your own ledger." },
      { icon: AudioLines, name: "Reminders in your own voice", body: "Read one consent sentence; Gnani voice cloning speaks your reminders and calls, still saying it is automated." },
      { icon: Voicemail, name: "Buyer voice notes understood", body: <>A buyer answers with a voice note; Gnani transcribes it and “<span lang="hi-Latn" translate="no">agle shukravar tak</span>” (by next Friday) becomes a promise date.</> },
    ],
  },
  {
    title: "Settle",
    blurb: "Most dues are settled, not fought.",
    items: [
      { icon: ShieldAlert, name: "Disputes that pause, not stall", body: "A complaint pauses reminders. Resume, issue a credit note (no interest on it) or escalate." },
      { icon: Percent, name: "Offers with the numbers shown", body: "Waive interest for payment by a date, or a small early-pay discount priced against 18.75% interest." },
      { icon: Users, name: "One page for the buyer", body: "Every open invoice, interest so far and offers, in the buyer's own language, paid together in one tap." },
      { icon: Banknote, name: "Match the bank statement", body: "Upload an SBI, HDFC, ICICI, Axis or Kotak statement; tick the matches Bakaya proposes; part payments handled." },
      { icon: Calculator, name: "Get paid now?", body: "Keep chasing, waive interest for quick payment, TReDS or the MSE council: each in rupees, days and worth today." },
      { icon: Lock, name: "Retention money", body: "The 5–10% a works buyer holds until the defect period ends moves to its own release invoice, chased only when due." },
    ],
  },
  {
    title: "Enforce",
    blurb: "When talking fails, the file is already built.",
    items: [
      { icon: FileText, name: "Demand letter you approve", body: "Cites s.15, s.16 and s.23 and states only what your records show. Nothing goes out without you." },
      { icon: Scale, name: "MSME ODR application", body: "Items a–h of the scheme guidelines filled from your ledger, with the interest worked out. Prints to PDF." },
      { icon: Gavel, name: "Case clock", body: "Counts down mediation, referral and award under the 2026 amendment as reported, with its caveat." },
    ],
  },
  {
    title: "Know",
    blurb: "The numbers an owner and a lender ask for.",
    items: [
      { icon: Layers, name: "How late the money is", body: "Ageing buckets, the amount past 45 days, days sales outstanding and on-time share." },
      { icon: BadgeIndianRupee, name: "Cash in the next 30 days", body: "Each invoice weighted by how that buyer has really paid you. Buyers graded A to D." },
      { icon: CircleCheck, name: "AI cost per recovery", body: "Every model call is metered, so you see what it cost to recover each rupee." },
      { icon: UserRound, name: "Buyer profiles and credit checks", body: "Each buyer's grade, history and timeline; a limit and an advance suggestion before you give credit again." },
      { icon: BarChart3, name: "Reports", body: "Twelve months of invoiced against collected, DSO and collection effectiveness, and who holds your money." },
      { icon: Receipt, name: "For your accountant", body: "Tally XML, GSTR-1 JSON, the MSME-1 statement for company buyers and an e-invoice QR check." },
      { icon: Building2, name: "Cluster view", body: "A weavers' society or DIC officer sees consenting members' overdue dues and ODR-ready cases in one place." },
    ],
  },
];

export function FeaturesSection() {
  return (
    <section id="features" className="border-t border-border py-24 md:py-32">
      <div className="mx-auto max-w-[1240px] px-5 md:px-8">
        <h2 className="max-w-[44rem] text-[36px] leading-[1.04] tracking-[-0.04em] text-ink md:text-[50px]">
          Everything between &ldquo;sent the goods&rdquo; and &ldquo;money received&rdquo;.
        </h2>
        <p className="mt-5 max-w-[40rem] text-[17px] leading-[1.65] text-ink-soft">
          {GROUPS.reduce((n, g) => n + g.items.length, 0)} things Bakaya does today, grouped by the owner&apos;s job. All of them run in the demo.
        </p>
        <div className="mt-14 grid gap-x-12 gap-y-14 md:grid-cols-2 lg:grid-cols-3">
          {GROUPS.map((g, gi) => (
            <div key={g.title}>
              <p className="flex items-baseline gap-3">
                <span className="font-mono text-[12px] text-carbon">0{gi + 1}</span>
                <span className="text-[22px] font-medium tracking-[-0.03em] text-ink">{g.title}</span>
              </p>
              <p className="mt-1 text-[14px] text-ink-soft">{g.blurb}</p>
              <ul className="mt-5 space-y-5">
                {g.items.map((it) => (
                  <li key={it.name} className="flex gap-3.5">
                    <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-surface text-ink">
                      <it.icon className="size-4" aria-hidden />
                    </span>
                    <span>
                      <span className="block text-[15px] font-semibold text-ink">{it.name}</span>
                      <span className="mt-0.5 block text-[14px] leading-[1.6] text-ink-soft">{it.body}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-14">
          <Link href="/login" className="inline-flex h-11 items-center rounded-full bg-ink px-5 text-[15px] font-medium text-white transition-[background-color,transform] hover:bg-khata-deep active:scale-[0.97]">
            Try it with the guided demo
          </Link>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- How it is built */

const FLOW = [
  { k: "Voice, photo or ledger", v: "Gnani Prisma speech-to-text (Sarvam for Odia), Claude vision, owner chat, CSV and Tally import" },
  { k: "Fields, checked", v: "Claude extracts, Gnani Evon steps in without Claude, built-in rules read Indian scripts without either; code checks the arithmetic and GSTIN" },
  { k: "Law as code", v: "s.15 due date, s.16 compound interest, part payments, credit notes, buyer-side costs: pure functions with public evals" },
  { k: "The ladder", v: "Code decides when; Claude or Evon writes the words with placeholders; code fills every amount and date; Gnani Timbre or your cloned voice speaks it" },
  { k: "WhatsApp and calls", v: "Opt-in utility templates from the supplier's number; browser voice calls with STOP, limits and human handover" },
  { k: "Money", v: "Signed payment webhooks (Razorpay links, UPI QR), credit notes, offers, plans; one buyer portal" },
  { k: "Filing", v: "Owner-approved demand letter, ODR application a–h, case clock; all printable" },
];

const TRUST = [
  "Models write words; code writes money and law. No rupee figure comes from a model.",
  "Every model step has a template fallback, so the ladder never stops.",
  "Buyer text is treated as untrusted data; the agent can only classify it.",
  "Anything legal waits for the owner's approval.",
  "Signed webhooks, tenant isolation, CSP and rate limits; each visitor gets a private sandbox.",
];

export function HowBuiltSection() {
  return (
    <section id="how" className="border-t border-border bg-surface py-24 md:py-32">
      <div className="mx-auto grid max-w-[1240px] grid-cols-[minmax(0,1fr)] gap-12 px-5 md:px-8 lg:grid-cols-[1.2fr_0.8fr] lg:gap-16">
        <div>
          <h2 className="text-[36px] leading-[1.04] tracking-[-0.04em] text-ink md:text-[50px]">How it is built</h2>
          <ol className="mt-10 space-y-0">
            {FLOW.map((f, i) => (
              <li key={f.k} className="relative grid grid-cols-[36px_1fr] gap-4 pb-7 last:pb-0">
                {i < FLOW.length - 1 && <span aria-hidden className="absolute top-8 bottom-0 left-[17px] w-px bg-ink/15" />}
                <span className="relative z-10 flex size-9 items-center justify-center rounded-full border border-border bg-surface font-mono text-[12px] text-ink">{i + 1}</span>
                <span>
                  <span className="block text-[16px] font-semibold text-ink">{f.k}</span>
                  <span className="mt-0.5 block text-[14px] leading-[1.6] text-ink-soft">{f.v}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
        <div>
          <h3 className="text-[22px] font-medium tracking-[-0.03em] text-ink">Why you can trust it with money</h3>
          <ul className="mt-6 divide-y divide-ink/10 border-y border-ink/10">
            {TRUST.map((t) => (
              <li key={t} className="py-4 text-[15px] leading-[1.6] text-ink">
                {t}
              </li>
            ))}
          </ul>
          <ProofStrip />
        </div>
      </div>
    </section>
  );
}

/** Live numbers anyone can check: fetched from the public evals endpoint. */
function ProofStrip() {
  const [legal, setLegal] = useState<{ passed: number; total: number } | null>(null);
  useEffect(() => {
    fetch("/api/evals?format=json")
      .then((r) => r.json())
      .then((d) => setLegal(d.legal ? { passed: d.legal.passed, total: d.legal.total } : null))
      .catch(() => {});
  }, []);
  return (
    <div className="mt-8 grid grid-cols-2 gap-4">
      <a href="/api/evals" target="_blank" rel="noreferrer nofollow" className="rounded-2xl bg-ink p-5 text-white transition-transform hover:-translate-y-0.5">
        <span className="block text-[32px] leading-none font-medium tracking-[-0.04em] figures">{legal ? `${legal.passed}/${legal.total}` : "…"}</span>
        <span className="mt-2 block text-[13px] text-white/70">legal checks pass, live, against hand-worked values</span>
      </a>
      <a href="/api/openapi" target="_blank" rel="noreferrer nofollow" className="rounded-2xl border border-border bg-paper p-5 text-ink transition-transform hover:-translate-y-0.5">
        <span className="block text-[32px] leading-none font-medium tracking-[-0.04em]">4</span>
        <span className="mt-2 block text-[13px] text-ink-soft">languages each way: Odia, Hindi, Bengali, English. Open API spec</span>
      </a>
    </div>
  );
}
