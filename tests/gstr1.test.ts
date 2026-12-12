import { describe, expect, it } from "vitest";
import { gstr1, gstr1Csv, type Gstr1Invoice } from "@/lib/gstr1";
import { Gstr1Query } from "@/lib/schemas";

const business = { gstin: "21ABCDE1234F1ZC" };
const month = "2026-11";
const invoice: Gstr1Invoice = {
  number: "A-1", invoice_date: "2026-11-02", buyer_gstin: "21AAFPD9012D1ZJ",
  subtotal: 100.1, gst_rate: 5, gst_amount: 5.01, total: 105.11,
};
const retail = { ...invoice, buyer_gstin: null, buyer_address: "Puri, Odisha 752001" };

describe("GSTR-1 preparation", () => {
  it("groups registered invoices by GSTIN and splits odd paise without changing the value", () => {
    const result = gstr1(business, [invoice, { ...invoice, number: "A-2" }], month);
    expect(result.gstin).toBe(business.gstin);
    expect(result.fp).toBe("112026");
    expect(result.b2b).toHaveLength(1);
    expect(result.b2b[0].ctin).toBe(invoice.buyer_gstin);
    expect(result.b2b[0].inv).toHaveLength(2);
    expect(result.b2b[0].inv[0]).toEqual({
      inum: "A-1", idt: "02-11-2026", val: 105.11, pos: "21", rchrg: "N", inv_typ: "R",
      itms: [{ num: 1, itm_det: { rt: 5, txval: 100.1, camt: 2.51, samt: 2.5, csamt: 0 } }],
    });
  });

  it("uses IGST for another state and preserves a leading zero", () => {
    const data = gstr1(business, [{ ...invoice, buyer_gstin: "07AAFPD9012D1ZJ" }], month);
    expect(data.b2b[0].inv[0].pos).toBe("07");
    expect(data.b2b[0].inv[0].itms[0].itm_det).toEqual({ rt: 5, txval: 100.1, iamt: 5.01, csamt: 0 });
  });

  it("groups B2CS by state and rate, with exact totals across registered and unregistered sales", () => {
    const data = gstr1(business, [
      invoice, retail, { ...retail, number: "B-2" }, { ...retail, number: "B-3", buyer_address: "Surat, Gujarat" },
      { ...retail, number: "B-4", subtotal: 100, gst_rate: 18, gst_amount: 18, total: 118 },
    ], month);
    expect(data.b2cs).toEqual([
      { pos: "21", rt: 5, txval: 200.2, camt: 5.01, samt: 5.01, csamt: 0, sply_ty: "INTRA", typ: "OE" },
      { pos: "24", rt: 5, txval: 100.1, iamt: 5.01, csamt: 0, sply_ty: "INTER", typ: "OE" },
      { pos: "21", rt: 18, txval: 100, camt: 9, samt: 9, csamt: 0, sply_ty: "INTRA", typ: "OE" },
    ]);
    expect(data.totals).toEqual({ taxable: 500.4, gst: 38.04, total: 538.44 });
    expect(data.warnings).toBeUndefined();
  });

  it("flags a missing place of supply for review", () => {
    const data = gstr1(business, [{ ...retail, buyer_address: null }], month);
    expect(data.b2cs[0].pos).toBe("21");
    expect(data.warnings?.[0]).toContain("A-1");
  });

  it("uses only the requested invoice month, including both ends", () => {
    const rows = ["2026-10-31", "2026-11-01", "2026-11-30", "2026-12-01"].map((invoice_date) => ({ ...invoice, invoice_date }));
    expect(gstr1(business, rows, month).b2b[0].inv.map((i) => i.idt)).toEqual(["01-11-2026", "30-11-2026"]);
    expect(gstr1(business, rows, "2027-11")).toMatchObject({ b2b: [], b2cs: [], totals: { total: 0 } });
    for (const period of ["2026-00", "2026-13", "2026-1", undefined]) expect(Gstr1Query.safeParse({ period }).success).toBe(false);
  });

  it("exports one injection-safe CSV row per registered invoice", () => {
    const csv = gstr1Csv(gstr1(business, [retail, { ...invoice, number: '=A1,"test"' }], month));
    expect(csv.trim().split("\r\n")).toHaveLength(2);
    expect(csv).toContain(`"'=A1,""test"""`);
    expect(csv).toContain('"02-11-2026","105.11","21"');
  });
});
