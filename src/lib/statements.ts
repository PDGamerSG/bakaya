import { round2, settlement } from "./legal";
import "server-only";
import { one, q } from "./db";
import { appUrl, id, token } from "./util";
import { audit, businessToday, getBuyer, HttpError, type Business, type Invoice } from "./repo";

/**
 * Statement of account with one-tap balance confirmation. A buyer's written
 * acknowledgement of the amount due is strong evidence for the ODR filing.
 */
export async function createStatement(biz: Business, buyerId: string) {
  const buyer = await getBuyer(biz.id, buyerId);
  if (!buyer) throw new HttpError(404, "Buyer not found");
  const today = businessToday(biz);
  const invs = await q<Invoice>(`SELECT * FROM invoices WHERE business_id = $1 AND buyer_id = $2 AND status <> 'paid' ORDER BY invoice_date`, [biz.id, buyerId]);
  const lines = invs.map((i) => {
    const { interest, remaining_principal, interest_so_far } = settlement(i, today);
    return { invoice: i.number, invoice_date: i.invoice_date, due_date: i.due_date, amount: remaining_principal, days_overdue: interest.daysOverdue, statutory_interest: interest_so_far };
  });
  const balance = Math.round(lines.reduce((s, l) => s + l.amount, 0) * 100) / 100;
  const stId = id("stm");
  const tok = token();
  await q(`INSERT INTO statements (id,business_id,buyer_id,token,as_of,balance,lines) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [stId, biz.id, buyerId, tok, today, balance, JSON.stringify(lines)]);
  await audit(biz.id, null, "agent", "statement.created", { statement_id: stId, buyer_id: buyerId, balance });
  return { id: stId, buyer, as_of: today, balance, lines, confirm_url: `${appUrl()}/statement/${tok}`, token: tok };
}

type StatementRow = { id: string; business_id: string; buyer_id: string; token: string; as_of: string; balance: number; lines: Awaited<ReturnType<typeof createStatement>>["lines"]; confirmed_at: string | null; confirmed_by: string | null; disputed_note: string | null };

export async function publicStatement(tok: string) {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(tok)) throw new HttpError(404, "Not found");
  const st = await one<StatementRow & { supplier: string; supplier_gstin: string | null; buyer: string; language: string }>(
    `SELECT s.*, b.name AS supplier, b.gstin AS supplier_gstin, y.name AS buyer, y.language FROM statements s JOIN businesses b ON b.id = s.business_id JOIN buyers y ON y.id = s.buyer_id AND y.business_id = s.business_id WHERE s.token = $1`,
    [tok],
  );
  if (!st) throw new HttpError(404, "Not found");
  const interest_so_far = round2(st.lines.reduce((sum, line) => sum + (line.statutory_interest ?? 0), 0));
  return { language: st.language, interest_so_far, supplier: st.supplier, supplier_gstin: st.supplier_gstin, buyer: st.buyer, as_of: st.as_of, balance: st.balance, lines: st.lines, confirmed_at: st.confirmed_at, confirmed_by: st.confirmed_by, disputed_note: st.disputed_note };
}

export async function respondToStatement(tok: string, input: { action: "confirm" | "dispute"; name: string; note?: string | null }) {
  const st = await one<StatementRow>(`SELECT * FROM statements WHERE token = $1`, [tok]);
  if (!st) throw new HttpError(404, "Not found");
  if (st.confirmed_at || st.disputed_note) throw new HttpError(409, "This statement already has a response");
  if (input.action === "confirm") {
    await q(`UPDATE statements SET confirmed_at = now(), confirmed_by = $2 WHERE id = $1`, [st.id, input.name]);
  } else {
    await q(`UPDATE statements SET disputed_note = $2, confirmed_by = $3 WHERE id = $1`, [st.id, input.note || "Disputed without details", input.name]);
  }
  await audit(st.business_id, null, "buyer", input.action === "confirm" ? "balance.confirmed" : "balance.disputed", { statement_id: st.id, buyer_id: st.buyer_id, balance: st.balance, by: input.name, note: input.note ?? null });
  return publicStatement(tok);
}

export async function statementsForBuyer(businessId: string, buyerId: string) {
  return q(`SELECT id, as_of, balance, lines, confirmed_at, confirmed_by, disputed_note, created_at FROM statements WHERE business_id = $1 AND buyer_id = $2 ORDER BY created_at DESC`, [businessId, buyerId]);
}
