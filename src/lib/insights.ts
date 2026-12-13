/**
 * Buyer-side leverage and scoring. Pure functions over invoice data.
 *
 * Regulatory consequences are conditional. A buyer name is only a hint.
 * 2019 Order para 3: "Every specified company shall file a return" by
 * "31st October ... and by 30th April" (ordinary filing calendar).
 * https://indiacode.gov.in/server/api/core/bitstreams/e3552d97-8223-4835-8456-fc64f3e5b5b0/content
 * S.O. 2751(E), para 2(i), amending para 3: "payments pending" for
 * "more than 45 days from the date of acceptance or the date of deemed
 * acceptance". The form also asks for late payments.
 * https://www.mca.gov.in/bin/dms/getdocument?mds=5d6WlpyCZCPzZo0CHi%252B7oA%253D%253D&type=open#page=5
 */
import { addDays, daysBetween, round2, settlement, type Payment } from "./legal";
import { deductionNote, FIRST_MSE_DEDUCTION_YEAR, taxReference } from "./legal-wording";

export const CORPORATE_TAX_RATE = Number(process.env.BUYER_TAX_RATE ?? 0.2517); // illustration only

type Inv = {
  subtotal: number;
  gst_amount: number;
  total: number;
  invoice_date: string;
  acceptance_date: string;
  due_date: string;
  status: string;
  paid_at: string | null;
  promise_date: string | null;
};

export function isCompany(name: string): boolean {
  return /\b(pvt|private)\b.*\b(ltd|limited)\b|\blimited\b|\bltd\b/i.test(name);
}

/** Indian financial year end (31 March) on or after a date. */
export function fyEnd(iso: string): string {
  const y = Number(iso.slice(0, 4));
  return iso.slice(5) <= "03-31" ? `${y}-03-31` : `${y + 1}-03-31`;
}

/** MSME Form I half-year that contains a date, and its filing due date. */
export function formIPeriod(iso: string): { period: string; ends: string; filing_due: string } {
  const y = Number(iso.slice(0, 4));
  const md = iso.slice(5);
  if (md >= "04-01" && md <= "09-30") return { period: `Apr–Sep ${y}`, ends: `${y}-09-30`, filing_due: `${y}-10-31` };
  const startYear = md <= "03-31" ? y - 1 : y;
  return { period: `Oct ${startYear}–Mar ${startYear + 1}`, ends: `${startYear + 1}-03-31`, filing_due: `${startYear + 1}-04-30` };
}

/**
 * First possible Form I period for a delay beyond day 45.
 * A half-year that already ended with the dues past 45 days, and whose return
 * is not yet due, comes first; otherwise the half-year in which day 46 falls
 * (or today, if later).
 */
export function formIFiling(day45: string, today: string): { period: string; ends: string; filing_due: string } {
  const cur = formIPeriod(today > day45 ? today : addDays(day45, 1));
  const curStart = cur.ends.endsWith("09-30") ? `${cur.ends.slice(0, 4)}-04-01` : `${Number(cur.ends.slice(0, 4)) - 1}-10-01`;
  const prev = formIPeriod(addDays(curStart, -1));
  if (day45 < prev.ends && today <= prev.filing_due) return prev;
  return cur;
}

export type BuyerCost = {
  applies: boolean;
  items: { id: string; label: string; amount: number | null; date: string | null; status: "now" | "upcoming" | "not_applicable"; basis: string }[];
  headline: string;
  note: string;
};

/** What staying unpaid costs the buyer, as of `today`. */
export function buyerCost(inv: Inv, buyerName: string, today: string, supplierEligible: boolean): BuyerCost {
  const open = inv.status !== "paid";
  const overdue = open && today > inv.due_date;
  const company = isCompany(buyerName);
  const items: BuyerCost["items"] = [];
  const { interest, remaining_principal } = settlement(inv, today);
  const unpaidShare = inv.total > 0 ? remaining_principal / inv.total : 0;

  // s.16 + s.23
  items.push({
    id: "s16_interest",
    label: "Estimated interest under MSMED s.16. Section 23 bars a deduction for this interest.",
    amount: overdue ? interest.interest : 0,
    date: addDays(inv.due_date, 1),
    status: overdue ? "now" : "upcoming",
    basis: `${interest.annualRatePct}% p.a. compounded monthly from ${addDays(inv.due_date, 1)}`,
  });

  // Keep the legacy item ID for saved clients and reminder history.
  const fy = fyEnd(today);
  const unpaidValue = round2(inv.subtotal * unpaidShare);
  const taxEstimate = today >= FIRST_MSE_DEDUCTION_YEAR && supplierEligible && open && unpaidValue > 0;
  items.push({
    id: "s43bh",
    label: deductionNote(today),
    amount: taxEstimate ? round2(unpaidValue * CORPORATE_TAX_RATE) : null,
    date: fy,
    status: !taxEstimate ? "not_applicable" : overdue ? "now" : "upcoming",
    basis: taxEstimate
      ? `Illustrative tax timing effect at ${Math.round(CORPORATE_TAX_RATE * 10000) / 100}% of ₹${unpaidValue.toLocaleString("en-IN")} (unpaid share before GST, allocated proportionally). Check the year ending ${fy}.`
      : "No estimate for this tax year, supplier or balance.",
  });

  // GST rule 37
  const day180 = addDays(inv.invoice_date, 180);
  const unpaidGst = round2(inv.gst_amount * unpaidShare);
  items.push({
    id: "gst_r37",
    label: "Input tax credit to reverse if unpaid 180 days after the invoice (CGST rule 37)",
    amount: inv.gst_amount > 0 ? unpaidGst : null,
    date: day180,
    status: inv.gst_amount <= 0 ? "not_applicable" : open && today >= day180 ? "now" : "upcoming",
    basis: inv.gst_amount > 0 ? `₹${unpaidGst.toLocaleString("en-IN")} of ITC on the unpaid share plus interest. Credit returns when paid.` : "No GST on this invoice",
  });

  // MSME Form I
  const day45 = addDays(inv.acceptance_date, 45);
  const f = formIFiling(day45, today);
  items.push({
    id: "msme_form_1",
    label: `Check MSME-1 for ${f.period} if the buyer is a specified company (usual filing date ${f.filing_due})`,
    amount: null,
    date: f.filing_due,
    status: !company || !supplierEligible ? "not_applicable" : open && today > day45 ? "now" : "upcoming",
    basis: company ? "Check dues beyond 45 days from acceptance or deemed acceptance. Company status inferred from name only." : "No company identified by name. Verify filing duties separately.",
  });

  const live = items.filter((i) => i.status === "now");
  return {
    applies: open && live.length > 0,
    items,
    headline: overdue
      ? `Estimated s.16 interest is ₹${interest.interest.toLocaleString("en-IN")}. Check tax timing and reporting separately.`
      : "Check the payment deadline and any separate reporting duties.",
    note: "Estimates only. Buyer books, turnover and tax regime are unverified. Presumptive income may allow no separate purchase deduction.",
  };
}

export type DeadlineId = "due" | "day45" | "fy_end" | "gst_180" | "form_i";

/** Upcoming dates that hurt the buyer, for escalation timing and the demo clock. */
export function buyerDeadlines(inv: Inv, buyerName: string, today: string) {
  const day45 = addDays(inv.acceptance_date, 45);
  const list: { id: DeadlineId; date: string; label: string }[] = [
    { id: "due", date: inv.due_date, label: "Statutory due date (s.15); interest starts the next day" },
    { id: "day45", date: day45, label: "45 days from acceptance or deemed acceptance. The s.15 deadline may be earlier." },
    { id: "gst_180", date: addDays(inv.invoice_date, 180), label: "180 days from invoice; GST input credit must be reversed" },
  ];
  if (today >= FIRST_MSE_DEDUCTION_YEAR) {
    list.push({ id: "fy_end", date: fyEnd(today), label: `Year end. Check whether late payment defers the deduction to the year of actual payment (${taxReference(today)}).` });
  }
  if (isCompany(buyerName)) {
    const f = formIFiling(day45, today);
    list.push({ id: "form_i", date: f.filing_due, label: `Check MSME-1 filing for ${f.period} if a specified company` });
  }
  return list
    .filter((d) => inv.status !== "paid" && d.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => ({ ...d, in_days: daysBetween(today, d.date) }));
}

export type BuyerScore = {
  score: number;
  grade: "A" | "B" | "C" | "D";
  invoices: number;
  paid: number;
  paid_on_time: number;
  avg_days_late: number;
  open_overdue: number;
  broken_promises: number;
  summary: string;
};

type PaymentRecord = Pick<Inv, "due_date" | "status" | "paid_at">;

/** Shared by the buyer grade and credit decisions. Include overdue open invoices in the average. */
export function paymentTiming(invs: PaymentRecord[], today: string) {
  const paid = invs.filter((i) => i.status === "paid" && i.paid_at);
  const lateDays = paid.map((i) => Math.max(0, daysBetween(i.due_date, i.paid_at!)));
  const onTime = lateDays.filter((d) => d === 0).length;
  const openOverdue = invs.filter((i) => i.status !== "paid" && today > i.due_date);
  const openLate = openOverdue.map((i) => daysBetween(i.due_date, today));
  const allLate = [...lateDays, ...openLate];
  const avgLate = allLate.length ? allLate.reduce((s, d) => s + d, 0) / allLate.length : 0;
  return {
    paid: paid.length, onTime, avgLate, openOverdue: openOverdue.length,
    worstOpenDaysOverdue: openLate.reduce((worst, days) => Math.max(worst, days), 0),
  };
}

/** Payment-behaviour score from this supplier's own history with the buyer. */
export function scoreBuyer(invs: Inv[], brokenPromises: number, today: string): BuyerScore {
  const { paid, onTime, avgLate, openOverdue, worstOpenDaysOverdue } = paymentTiming(invs, today);
  let score = 100;
  score -= Math.min(40, avgLate * 0.8);
  score -= openOverdue * 8;
  score -= brokenPromises * 12;
  // A long-overdue open invoice is not diluted by many on-time payments.
  score -= Math.min(20, worstOpenDaysOverdue * 0.3);
  if (paid) score += (onTime / paid) * 10;
  score = Math.max(0, Math.min(100, Math.round(score)));
  // An invoice open more than 45 days past its due date keeps the grade at B or lower.
  if (worstOpenDaysOverdue > 45) score = Math.min(score, 79);
  const grade = score >= 80 ? "A" : score >= 60 ? "B" : score >= 40 ? "C" : "D";
  return {
    score,
    grade,
    invoices: invs.length,
    paid,
    paid_on_time: onTime,
    avg_days_late: Math.round(avgLate),
    open_overdue: openOverdue,
    broken_promises: brokenPromises,
    summary: `${grade}: ${paid}/${invs.length} paid, avg ${Math.round(avgLate)} days late, ${openOverdue} overdue now, ${brokenPromises} broken promise(s).`,
  };
}

/**
 * Settlement band for the ODR portal's voluntary pre-council stage. The owner
 * approves a band; it is an offer, not a waiver of rights until accepted.
 */
export function settlementBand(inv: Inv, today: string) {
  const { interest: i } = settlement(inv, today);
  if (i.daysOverdue <= 0 || i.principal <= 0) return null;
  const middle = round2(i.principal + round2(i.interest / 2));
  return {
    as_of: today,
    full_claim: i.totalDue,
    options: [
      { id: "fast", label: "Principal only, paid within 7 days", amount: i.principal, pay_by: addDays(today, 7), waives: `₹${i.interest.toLocaleString("en-IN")} interest` },
      { id: "middle", label: "Principal + half the interest, within 15 days", amount: middle, pay_by: addDays(today, 15), waives: `₹${round2(i.totalDue - middle).toLocaleString("en-IN")} interest` },
      { id: "full", label: "Full statutory claim", amount: i.totalDue, pay_by: null, waives: "nothing" },
    ],
    note: "Offer for the portal's pre-council negotiation stage. If not accepted, the full claim with further interest stands.",
  };
}

type ForecastRow = {
  id: string;
  total: number;
  balance?: number;
  payments?: Payment[] | null;
  due_date: string;
  promise_date: string | null;
  status: string;
  dispute?: { status: string } | null;
  plan?: { date: string; amount: number; paid_target?: number }[] | null;
  buyer_score: number;
};

/** Allocate receipts to the earliest instalments first, including part-paid ones. */
function unpaidInstalments(row: ForecastRow, balance: number) {
  const plan = [...(row.plan ?? [])].sort((a, b) => a.date.localeCompare(b.date));
  const paid = round2(row.total - balance);
  // Older plans without cumulative targets cover the balance at agreement.
  let target = round2(row.total - plan.reduce((sum, part) => sum + part.amount, 0));
  let allocated = 0;
  return plan.map((part, index) => {
    target = part.paid_target ?? round2(target + part.amount);
    const unpaid = index === plan.length - 1 ? balance : Math.min(balance, Math.max(0, round2(target - paid)));
    const amount = Math.max(0, round2(unpaid - allocated));
    allocated = round2(allocated + amount);
    return { date: part.date, amount };
  });
}

/** Only scheduled amounts in the window contribute to face value and expected cash. */
export function cashForecast(rows: ForecastRow[], today: string, days = 30) {
  const horizon = addDays(today, days);
  const bucket = () => ({ total: 0, invoice_ids: [] as string[] });
  const buckets = {
    due: bucket(), promised: bucket(), instalments: bucket(),
    unscheduled_overdue: bucket(), disputed: bucket(),
  };
  type Scheduled = "due" | "promised" | "instalments";
  const lines: { invoice_id: string; bucket: Scheduled; date: string; amount: number; weighted: number }[] = [];
  function add(key: keyof typeof buckets, id: string, amount: number) {
    const b = buckets[key];
    b.total = round2(b.total + amount);
    if (b.invoice_ids.at(-1) !== id) b.invoice_ids.push(id);
  }
  for (const row of rows) {
    if (row.status === "paid" || row.status === "stopped") continue;
    const balance = row.balance ?? settlement(row, today).remaining_principal;
    if (balance <= 0) continue;
    if (row.status === "disputed" || row.dispute?.status === "open") {
      add("disputed", row.id, balance);
      continue;
    }
    const promised = row.promise_date && row.promise_date >= today;
    const key = row.plan?.length ? "instalments" : promised ? "promised" : "due";
    const schedule = row.plan?.length
      ? unpaidInstalments(row, balance)
      : [{ date: promised ? row.promise_date! : row.due_date, amount: balance }];
    const weight = Math.max(0.1, Math.min(0.95, row.buyer_score / 100)) * (key === "due" ? 0.85 : 1);
    for (const { date, amount } of schedule) {
      if (amount <= 0 || date > horizon) continue;
      if (date < today) {
        add("unscheduled_overdue", row.id, amount);
        continue;
      }
      add(key, row.id, amount);
      lines.push({ invoice_id: row.id, bucket: key, date, amount, weighted: round2(amount * weight) });
    }
  }
  return {
    horizon_days: days,
    face_value: round2(lines.reduce((sum, line) => sum + line.amount, 0)),
    expected: round2(lines.reduce((sum, line) => sum + line.weighted, 0)),
    by_date: lines.sort((a, b) => a.date.localeCompare(b.date)),
    buckets,
  };
}

export type CashForecast = ReturnType<typeof cashForecast>;

/**
 * Invoice discounting hint. Companies with turnover over Rs 250 crore and all
 * central public sector enterprises must be on a TReDS platform (RXIL,
 * M1xchange, Invoicemart). There the buyer accepts the invoice, financiers bid,
 * and the supplier is paid early without recourse. Bakaya cannot see turnover,
 * so the hint is shown for company buyers and the owner decides.
 */
export function financingHint(inv: { balance: number; status: string }, buyerName: string) {
  if (!isCompany(buyerName) || inv.status === "paid") return null;
  return {
    option: "treds",
    title: "Get paid now through TReDS",
    detail: "If this buyer has turnover above ₹250 crore or is a central public sector enterprise, it must be registered on a TReDS platform (RXIL, M1xchange, Invoicemart). Upload the invoice there; once the buyer accepts it, financiers bid and you are paid in days, without recourse to you.",
    checklist: ["Udyam certificate", "PAN and GSTIN", "Bank account and cancelled cheque", `Invoice with ₹${inv.balance.toLocaleString("en-IN")} outstanding`],
    note: "Referral only. Bakaya does not know the buyer's turnover or registration status.",
  };
}

export type AgeRow = { buyer_id: string; buyer_name: string; balance: number; due_date: string; invoice_date: string; status: string; total: number; paid_at: string | null };

export const AGE_BUCKETS = [
  { id: "not_due", label: "Not yet due", min: -Infinity, max: 0 },
  { id: "d1_15", label: "1–15 days late", min: 1, max: 15 },
  { id: "d16_45", label: "16–45 days late", min: 16, max: 45 },
  { id: "d46_90", label: "46–90 days late", min: 46, max: 90 },
  { id: "d90_plus", label: "Over 90 days late", min: 91, max: Infinity },
] as const;

/**
 * Receivables ageing by days past the s.15 due date, overall and per buyer,
 * plus the usual collection measures:
 * - DSO: outstanding today ÷ invoiced in the last `window` days × `window`.
 * - Average days to pay: invoice date to payment, over paid invoices.
 * - On-time share: paid invoices settled by their statutory due date.
 */
export function ageing(rows: AgeRow[], today: string, window = 90) {
  const bucketOf = (late: number) => AGE_BUCKETS.find((b) => late >= b.min && late <= b.max)!.id;
  const empty = () => Object.fromEntries(AGE_BUCKETS.map((b) => [b.id, 0])) as Record<(typeof AGE_BUCKETS)[number]["id"], number>;
  const overall = empty();
  const byBuyer = new Map<string, { buyer_id: string; buyer_name: string; total: number; buckets: ReturnType<typeof empty> }>();
  for (const r of rows) {
    if (r.status === "paid" || r.balance <= 0) continue;
    const b = bucketOf(daysBetween(r.due_date, today));
    overall[b] += r.balance;
    const cur = byBuyer.get(r.buyer_id) ?? { buyer_id: r.buyer_id, buyer_name: r.buyer_name, total: 0, buckets: empty() };
    cur.buckets[b] += r.balance;
    cur.total += r.balance;
    byBuyer.set(r.buyer_id, cur);
  }
  const outstanding = Object.values(overall).reduce((s, v) => s + v, 0);
  const since = addDays(today, -window);
  const invoiced = rows.filter((r) => r.invoice_date > since && r.invoice_date <= today).reduce((s, r) => s + r.total, 0);
  const paid = rows.filter((r) => r.status === "paid" && r.paid_at);
  const daysToPay = paid.map((r) => Math.max(0, daysBetween(r.invoice_date, r.paid_at!)));
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return {
    as_of: today,
    buckets: AGE_BUCKETS.map((b) => ({ id: b.id, label: b.label, amount: r2(overall[b.id]), share: outstanding ? r2(overall[b.id] / outstanding) : 0 })),
    beyond_45_days: r2(overall.d46_90 + overall.d90_plus),
    by_buyer: [...byBuyer.values()].sort((a, b) => b.total - a.total).map((x) => ({ ...x, total: r2(x.total), buckets: Object.fromEntries(Object.entries(x.buckets).map(([k, v]) => [k, r2(v)])) })),
    dso_days: invoiced > 0 ? Math.round((outstanding / invoiced) * window) : null,
    dso_window_days: window,
    avg_days_to_pay: daysToPay.length ? Math.round(daysToPay.reduce((s, d) => s + d, 0) / daysToPay.length) : null,
    on_time_share: paid.length ? r2(paid.filter((r) => r.paid_at! <= r.due_date).length / paid.length) : null,
  };
}
