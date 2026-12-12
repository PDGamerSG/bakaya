import { describe, expect, it } from "vitest";
import { IMPORT_TEMPLATE, mapHeader, parseAmount, parseCsv, parseDate, validateRows } from "@/lib/csv-import";

describe("CSV parsing", () => {
  it("handles quotes, embedded commas, doubled quotes, CRLF and BOM", () => {
    expect(parseCsv('﻿a,b\r\n"x, y","say ""hi"""\r\n\r\n1,2')).toEqual([["a", "b"], ["x, y", 'say "hi"'], ["1", "2"]]);
  });
  it("maps Tally-style and plain headers", () => {
    expect(mapHeader(["Voucher No", "Party Name", "Voucher Date", "Taxable Value", "GST %"])).toEqual({ number: 0, buyer: 1, invoice_date: 2, taxable: 3, gst_rate: 4 });
  });
  it("reads Indian dates and amounts", () => {
    expect(parseDate("02/11/2026")).toBe("2026-11-02");
    expect(parseDate("2.1.2027")).toBe("2027-01-02");
    expect(parseDate("2026-11-02")).toBe("2026-11-02");
    expect(parseDate("31/02/2026")).toBeNull();
    expect(parseAmount("₹1,23,456.50")).toBe(123456.5);
    expect(parseAmount("Rs. 5,000/-")).toBe(5000);
    expect(parseAmount("abc")).toBeNull();
  });
});

describe("row validation", () => {
  const today = "2026-12-12";
  it("accepts the published template", () => {
    const { rows, errors } = validateRows(parseCsv(IMPORT_TEMPLATE), today);
    expect(errors).toEqual([]);
    expect(rows[0]).toMatchObject({ number: "UHW/25-26/210", buyer: "Shree Ram Textiles", invoice_date: "2026-11-02", acceptance_date: "2026-11-04", agreed_due_date: "2026-12-04", taxable: 84000, gst_rate: 5, language: "hi-IN" });
    expect(rows[1]).toMatchObject({ acceptance_date: "2026-11-15", agreed_due_date: null, paid: 10000, language: "od-IN" });
  });
  it("derives the taxable value from a GST-inclusive total", () => {
    const { rows } = validateRows(parseCsv("party,date,total,gst %\nA Co,01/12/2026,10500,5"), today);
    expect(rows[0].taxable).toBe(10000);
  });
  it("reports every problem with its line number", () => {
    const { rows, errors } = validateRows(parseCsv("buyer,date,amount,gst_rate,gstin,language\nX,40/13/2026,0,7,21ABCDE1234F1ZX,tamil\nGood Co,01/12/2026,500,,,"), today);
    expect(rows).toHaveLength(1);
    expect(errors[0].line).toBe(2);
    expect(errors[0].errors.join("|")).toMatch(/buyer name.*date.*GST rate.*amount.*GSTIN.*language/);
  });
  it("rejects files without the needed columns or rows", () => {
    expect(validateRows(parseCsv("foo,bar\n1,2"), today).errors[0].errors[0]).toMatch(/Missing column/);
    expect(validateRows(parseCsv("buyer,date,amount"), today).errors[0].errors[0]).toMatch(/header row and at least one/);
  });
  it("rejects future dates and over-payment", () => {
    const { errors } = validateRows(parseCsv("buyer,date,amount,paid\nA Co,01/01/2027,100,0\nB Co,01/12/2026,100,500"), today);
    expect(errors.map((e) => e.errors[0])).toEqual(["invoice date is in the future", "amount paid is more than the invoice total"]);
  });
});
