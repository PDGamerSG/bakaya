import { parseAmount, parseCsv, parseDate } from "./csv-import";

export type Credit = {
  line: number;
  date: string;
  narration: string;
  reference: string;
  amount: number;
};

export type OpenInvoice = {
  id: string;
  number: string;
  buyer_name: string;
  outstanding: number;
  invoice_date: string;
};

export type Proposal = {
  invoice_id: string;
  number: string;
  buyer_name: string;
  outstanding: number;
  amount: number;
  confidence: "high" | "medium" | "low";
  reasons: string[];
};

type SkippedLine = { line: number; reason: string };
export type StatementPreview = { credits: Credit[]; proposals: (Proposal | null)[]; skipped: SkippedLine[] };

function columns(row: string[]) {
  const names = row.map((s) => s.toLowerCase().replace(/[^a-z]/g, ""));
  const find = (...aliases: string[]) => {
    for (const name of aliases) {
      const i = names.indexOf(name);
      if (i >= 0) return i;
    }
    return -1;
  };
  return {
    date: find("txndate", "transactiondate", "date", "valuedate"),
    narration: find("description", "narration", "particulars", "remarks", "transactionremarks"),
    reference: find("refnochequeno", "chqrefno", "reference", "utr"),
    credit: find("credit", "depositamt", "deposits", "cramount"),
    debit: find("debit", "withdrawalamt", "withdrawals", "dramount"),
    amount: find("amount"),
    type: find("crdr", "drcr", "type"),
  };
}

const months = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
function statementDate(value: string) {
  const short = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2})$/);
  if (short) return parseDate(short[1] + "/" + short[2] + "/20" + short[3]);
  const named = value.match(/^(\d{1,2})\s+([a-z]{3})\s+(\d{4})$/i);
  if (named) return parseDate([named[1], months.indexOf(named[2].toLowerCase()) + 1, named[3]].join("/"));
  return parseDate(value);
}

export function parseStatement(csv: string) {
  const lines: number[] = [];
  const data = parseCsv(csv, lines);
  const rows: Credit[] = [];
  const skipped: SkippedLine[] = [];
  let col: ReturnType<typeof columns> | undefined;
  for (const [i, row] of data.entries()) {
    const line = lines[i];
    if (!col) {
      const h = columns(row);
      if (h.date >= 0 && h.narration >= 0 && (h.credit >= 0 || (h.amount >= 0 && h.type >= 0))) col = h;
      continue;
    }
    const get = (index: number) => row[index]?.trim() ?? "";
    const single = col.credit < 0;
    const type = get(col.type).toLowerCase();
    const amount = parseAmount(get(single ? col.amount : col.credit));
    const debit = parseAmount(get(col.debit)) ?? 0;
    if (single && /^(dr|debit)$/.test(type)) continue;
    if (!single && debit > 0 && !amount) continue;
    const date = statementDate(get(col.date));
    const reference = get(col.reference);
    if (single && !/^(cr|credit)$/.test(type)) skipped.push({ line, reason: "Unknown credit or debit type" });
    else if (debit > 0) skipped.push({ line, reason: "Both credit and debit amounts are present" });
    else if (!amount || !Number.isSafeInteger(Math.round(amount * 100))) skipped.push({ line, reason: "Missing or invalid credit amount" });
    else if (!date) skipped.push({ line, reason: "Invalid transaction date" });
    else if (reference.length > 200) skipped.push({ line, reason: "Reference exceeds 200 characters" });
    else rows.push({ line, date, amount, narration: get(col.narration), reference });
  }
  if (!col) skipped.push({ line: 1, reason: "Could not find date, narration and credit columns" });
  return { rows, skipped };
}

const ignored = new Set(["pvt", "ltd", "the", "and", "private", "limited"]);
function words(text: string) {
  return new Set(text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu));
}

function invoicePattern(number: string) {
  const escaped = number.trim().replace(/[.*+?^$()|[\]\\]/g, "\\$&");
  return new RegExp("(?<![\\p{L}\\p{N}])" + escaped + "(?![\\p{L}\\p{N}])", "iu");
}

const paise = (value: number) => Math.round(value * 100);

/** Return one entry per credit, in statement order. Reserve stronger matches first. */
export function proposeMatches(credits: Credit[], openInvoices: OpenInvoice[]): (Proposal | null)[] {
  const invoices = openInvoices.map((inv) => ({
    ...inv,
    pattern: invoicePattern(inv.number),
    tokens: [...words(inv.buyer_name)].filter((w) => !ignored.has(w)),
    remaining: paise(inv.outstanding),
  }));
  const proposals: (Proposal | null)[] = credits.map(() => null);
  function bestMatch(credit: Credit) {
    const amount = paise(credit.amount);
    const narration = words(credit.narration);
    // An explicit invoice number must not redirect to a different bill just
    // because its amount happens to fit, even if the named bill is ineligible.
    const named = invoices.filter((inv) => inv.number.trim() && inv.pattern.test(credit.narration));
    const number = named.length > 0;
    let best = null;
    let tied = false;
    for (const inv of number ? named : invoices) {
      if (credit.date < inv.invoice_date || inv.remaining <= 0 || amount <= 0) continue;
      const balance = paise(inv.outstanding);
      // The ₹1 tolerance only applies to a single credit, never across parts.
      if (amount > inv.remaining && (inv.remaining < balance || amount > balance + 100)) continue;
      const exact = Math.abs(amount - balance) <= 100;
      const buyer = inv.tokens.filter((word) => narration.has(word)).length >= 2;
      const score = (number ? 7 : 0) + (exact ? 4 : 0) + (buyer ? 2 : 0);
      if (!score) continue;
      if (!best || score > best.score) {
        best = { inv, score, number, exact, buyer };
        tied = false;
      } else if (score === best.score) tied = true;
    }
    return { amount, best, tied };
  }

  const candidates = credits.map((credit, index) => ({ index, ...bestMatch(credit) }));
  candidates.sort((a, b) => (b.best?.score ?? 0) - (a.best?.score ?? 0));
  for (const { index, amount, best, tied } of candidates) {
    if (!best) continue;
    const { number, exact, buyer } = best;
    let inv = best.inv;
    if (amount > inv.remaining && inv.remaining < paise(inv.outstanding)) {
      // Another credit reserved this invoice. Only fall back to an equal match.
      if (!tied) continue;
      const alternate = bestMatch(credits[index]).best;
      if (!alternate || alternate.score !== best.score) continue;
      inv = alternate.inv;
    }
    const applied = Math.min(amount, inv.remaining);
    const reasons = [];
    if (number) reasons.push("Invoice number in narration");
    if (exact) reasons.push(amount === paise(inv.outstanding) ? "Amount matches the balance" : "Amount is within ₹1 of the balance");
    if (buyer) reasons.push("Buyer name in narration");
    if (tied) reasons.push("Other invoices match equally well");
    if (applied < amount) reasons.push("Only the outstanding balance can be applied");
    let confidence: Proposal["confidence"] = "medium";
    if (tied || (!number && !exact)) confidence = "low";
    else if (exact && (number || buyer) && applied === amount) confidence = "high";
    proposals[index] = {
      invoice_id: inv.id,
      number: inv.number,
      buyer_name: inv.buyer_name,
      outstanding: inv.outstanding,
      amount: applied / 100,
      confidence,
      reasons,
    };
    inv.remaining -= applied;
  }
  return proposals;
}
