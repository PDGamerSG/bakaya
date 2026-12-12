import { addDays, daysBetween, round2, statutoryInterest } from "./legal";

/**
 * "Get paid now?" — the owner's realistic options for one open invoice, in
 * rupees and days, all computed in code. These are ESTIMATES: buyer
 * behaviour comes from its own payment record, TReDS terms from the rate the
 * owner enters, and the MSEFC timeline from the statute's outer limits.
 */

export type OptionInput = {
  today: string;
  due_date: string;
  principal: number; // remaining principal
  interest_so_far: number;
  buyer_score: number | null; // 0..100 from the buyer grade
  avg_days_late: number | null;
  is_company: boolean;
  treds_rate_pct: number; // annual discount rate the owner expects on TReDS
  capital_cost_pct: number; // owner's own cost of money, to compare dates
};

export type PayOption = {
  id: "wait" | "waive_interest" | "treds" | "msefc";
  title: string;
  cash: number; // rupees received if it works
  on: string; // expected date
  days: number;
  likelihood: number | null; // 0..1, null when not modelled
  worth_today: number; // cash discounted to today at the owner's cost of money
  gives_up: number; // versus the full legal claim on that date
  notes: string[];
};

const pv = (amount: number, days: number, ratePct: number) => round2(amount / (1 + (ratePct / 100) * (Math.max(0, days) / 365)));

export function payOptions(i: OptionInput) {
  const p = Math.max(0, i.buyer_score ?? 60) / 100;
  const lateBy = Math.max(0, i.avg_days_late ?? 30);
  // When this buyer usually pays, but never in the past.
  const usual = addDays(i.due_date, lateBy);
  const waitOn = usual > i.today ? usual : addDays(i.today, 30);
  const claimOn = (date: string) => round2(i.principal + statutoryInterest(i.principal, i.due_date, date).interest);

  const options: PayOption[] = [];

  {
    const days = daysBetween(i.today, waitOn);
    const full = claimOn(waitOn);
    options.push({
      id: "wait",
      title: "Keep chasing with the reminder ladder",
      cash: full,
      on: waitOn,
      days,
      likelihood: round2(p),
      worth_today: pv(full, days, i.capital_cost_pct),
      gives_up: 0,
      notes: [
        `This buyer pays about ${lateBy} days after the due date on average.`,
        "Includes s.16 interest to that date; many buyers pay the principal only.",
      ],
    });
  }

  {
    const on = addDays(i.today, 7);
    const full = claimOn(on);
    options.push({
      id: "waive_interest",
      title: "Offer to waive interest if paid within 7 days",
      cash: round2(i.principal),
      on,
      days: 7,
      likelihood: round2(Math.min(0.95, p + 0.2)),
      worth_today: pv(i.principal, 7, i.capital_cost_pct),
      gives_up: round2(full - i.principal),
      notes: ["Uses the settlement offer already on this page.", "s.16 makes interest payable; waiving it is your choice."],
    });
  }

  if (i.is_company) {
    // A financier discounts the factoring unit from funding (about 3 days) to its due date.
    const fundOn = addDays(i.today, 3);
    const unitDue = i.due_date > fundOn ? i.due_date : addDays(fundOn, 60);
    const tenor = Math.max(1, daysBetween(fundOn, unitDue));
    const cash = round2(i.principal * (1 - (i.treds_rate_pct / 100) * (tenor / 365)));
    options.push({
      id: "treds",
      title: "Sell the invoice on TReDS",
      cash,
      on: fundOn,
      days: 3,
      likelihood: null,
      worth_today: pv(cash, 3, i.capital_cost_pct),
      gives_up: round2(claimOn(fundOn) - cash),
      notes: [
        `Estimate at ${i.treds_rate_pct}% a year for ${tenor} days; without recourse to you once funded.`,
        "Only if the buyer is on RXIL, M1xchange or Invoicemart and accepts the invoice. Bakaya has no TReDS integration.",
      ],
    });
  }

  {
    // s.18: mediation within 90 days of reference, then arbitration award within 90 days.
    const on = addDays(i.today, 180);
    const full = claimOn(on);
    options.push({
      id: "msefc",
      title: "File with the MSE Facilitation Council (MSME ODR)",
      cash: full,
      on,
      days: 180,
      likelihood: null,
      worth_today: pv(full, 180, i.capital_cost_pct),
      gives_up: 0,
      notes: [
        "The legal maximum for mediation plus an award; councils often take longer.",
        "To challenge the award the buyer must first deposit 75% of it (s.19).",
      ],
    });
  }

  const best = [...options].sort((a, b) => (b.worth_today * (b.likelihood ?? 0.5)) - (a.worth_today * (a.likelihood ?? 0.5)))[0];
  return {
    principal: round2(i.principal),
    interest_so_far: round2(i.interest_so_far),
    assumptions: { treds_rate_pct: i.treds_rate_pct, capital_cost_pct: i.capital_cost_pct, buyer_score: i.buyer_score, avg_days_late: i.avg_days_late },
    options,
    suggestion: best?.id ?? null,
    caveat: "Estimates to compare options, not advice. Worth today discounts each amount to today at your own cost of money.",
  };
}

export type PayOptions = ReturnType<typeof payOptions>;
