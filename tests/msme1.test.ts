import { describe, expect, it } from "vitest";
import { parseCsv } from "@/lib/csv-import";
import { msme1Csv, msme1Html, msme1Statement, periodFor, statementEnd, type StatementInvoice } from "@/lib/msme1";

const business = { name: "Utkal", udyam_no: "UDYAM-OD-19-0012345", today: "2026-10-01" };
const buyer = { id: "buyer-1", name: "Store & Co" };
const inv: StatementInvoice = {
  buyer_id: buyer.id, number: "A/1", invoice_date: "2026-08-01", acceptance_date: "2026-08-15",
  agreed_due_date: null, total: 100, paid_at: null, payments: [],
};
const statement = (...invoices: StatementInvoice[]) => msme1Statement(business, buyer, invoices);

describe("MSME-1 half-years", () => {
  it("switches periods on April 1 and October 1", () => {
    const h1 = { label: "Apr–Sep 2026", start: "2026-04-01", end: "2026-09-30", fileBy: "2026-10-31" };
    expect(periodFor("2026-03-31")).toEqual({ label: "Oct 2025–Mar 2026", start: "2025-10-01", end: "2026-03-31", fileBy: "2026-04-30" });
    expect(periodFor("2026-04-01")).toEqual(h1);
    expect(periodFor("2026-09-30")).toEqual(h1);
    expect(periodFor("2026-10-01")).toEqual({ label: "Oct 2026–Mar 2027", start: "2026-10-01", end: "2027-03-31", fileBy: "2027-04-30" });
  });

  it("defaults to the last finished period on the business clock and honours explicit years", () => {
    expect(statementEnd("2026-04-01")).toBe("2026-03-31");
    expect(statementEnd("2026-09-30")).toBe("2026-03-31");
    expect(statementEnd("2026-10-01")).toBe("2026-09-30");
    expect(statementEnd("2027-01-01")).toBe("2026-09-30");
    expect(statementEnd(business.today, "2025-H1")).toBe("2025-09-30");
    expect(statementEnd(business.today, "2025-H2")).toBe("2026-03-31");
  });
});

describe("MSME-1 statement", () => {
  it("requires more than 45 days from acceptance, regardless of the s.15 due date", () => {
    const result = statement(inv, { ...inv, acceptance_date: "2026-08-16" });
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({ daysOutstanding: 46, dueDate: "2026-08-30", amountDue: 100, paidDate: null });
    expect(statement({ ...inv, agreed_due_date: "2026-11-01" }).rows[0].dueDate).toBe("2026-09-29");
  });

  it("excludes other buyers, later invoices and payments made on day 45", () => {
    expect(statement({ ...inv, buyer_id: "other" }, { ...inv, invoice_date: "2026-10-01" }, { ...inv, paid_at: "2026-09-29" }).rows).toEqual([]);
  });

  it("counts late settlements on either boundary but skips earlier settlements", () => {
    const old = { ...inv, invoice_date: "2026-01-01", acceptance_date: "2026-01-01" };
    const result = statement({ ...old, paid_at: "2026-03-31" }, { ...old, paid_at: "2026-04-01" }, { ...inv, paid_at: "2026-09-30" });
    expect(result.rows.map((r) => r.paidDate)).toEqual(["2026-04-01", "2026-09-30"]);
    expect(result.rows[0].daysOutstanding).toBe(90);
    expect(result.totalDue).toBe(0);
    expect(result.totalPaidLate).toBe(200);
  });

  it("rebuilds the historical balance even if the invoice is now fully paid", () => {
    const result = statement({ ...inv, paid_at: "2026-10-03", payments: [
      { amount: 20.01, date: "2026-08-19" }, { amount: 10, date: "2026-08-30", method: "credit_note" },
      { amount: 15.25, date: "2026-09-30" }, { amount: 54.74, date: "2026-10-03" },
    ] });
    expect(result.rows[0]).toMatchObject({ amountDue: 54.74, paidLate: 15.25, paidDate: null });
    expect(result.totalDue).toBe(54.74);
    expect(result.totalPaidLate).toBe(15.25);
  });

  it("separates late cash from earlier payments and adjustments", () => {
    const result = statement({ ...inv, paid_at: "2026-09-30", payments: [
      { amount: 20, date: "2026-08-20" }, { amount: 10, date: "2026-09-30", method: "early_discount" },
      { amount: 70, date: "2026-09-30" },
    ] });
    expect(result.rows[0]).toMatchObject({ amountDue: 0, paidLate: 70, paidDate: "2026-09-30" });
  });

  it("escapes HTML, keeps the filing caveat and neutralises CSV formulas", () => {
    const result = statement({ ...inv, number: '=1,"<script>"' });
    const html = msme1Html(result);
    expect(html).toContain("Store &amp; Co");
    expect(html).not.toContain("<script>");
    expect(html).toContain(business.udyam_no);
    expect(html).toContain("File by 2026-10-31");
    expect(html).toContain("Only companies that meet the Order's conditions file MSME-1; check with your company secretary.");
    const csv = parseCsv(msme1Csv(result));
    expect(csv[1][0]).toBe(`'=1,"<script>"`);
    expect(csv[2][3]).toBe("100.00");
  });

  it("labels projections for an unfinished period", () => {
    const result = msme1Statement(business, buyer, [inv], "2027-03-31");
    expect(msme1Html(result)).toContain("Projection");
    expect(msme1Csv(result)).toContain("Projection");
  });
});
