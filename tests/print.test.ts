import { describe, expect, it } from "vitest";
import { gstSplit, invoiceHtml, letterHtml, rupeesInWords } from "@/lib/print";

describe("printable documents", () => {
  it("writes rupees in words with Indian numbering", () => {
    expect(rupeesInWords(327816.87)).toBe("Rupees Three Lakh Twenty Seven Thousand Eight Hundred Sixteen and Eighty Seven Paise Only");
    expect(rupeesInWords(12500000)).toBe("Rupees One Crore Twenty Five Lakh Only");
    expect(rupeesInWords(88200)).toBe("Rupees Eighty Eight Thousand Two Hundred Only");
    expect(rupeesInWords(0)).toBe("Rupees Zero Only");
  });
  it("splits GST into CGST+SGST within a state and IGST across states", () => {
    expect(gstSplit("21ABCDE1234F1ZC", "21AAFPD9012D1ZJ", 4200)).toEqual([{ label: "CGST", amount: 2100 }, { label: "SGST", amount: 2100 }]);
    expect(gstSplit("21ABCDE1234F1ZC", "24AAACS1234B1Z6", 4200)).toEqual([{ label: "IGST", amount: 4200 }]);
    expect(gstSplit("21ABCDE1234F1ZC", null, 0)).toEqual([]);
  });
  const biz = { name: "Utkal Handloom Weavers", gstin: "21ABCDE1234F1ZC", udyam_no: "UDYAM-OD-19-0012345", category: "micro" };
  const inv = { number: "UHW/052", invoice_date: "2026-11-02", acceptance_date: "2026-11-02", due_date: "2026-11-17", items: [{ description: "Sarees <b>", qty: 10, unit: "pcs", rate: 8400, amount: 84000 }], subtotal: 84000, gst_rate: 5, gst_amount: 4200, total: 88200, doc_type: "tax_invoice" };
  it("prints the MSMED payment terms and escapes database text", () => {
    const html = invoiceHtml(biz, { name: '<script>alert(1)</script>', gstin: "24AAACS1234B1Z6" }, inv);
    expect(html).toContain("Tax Invoice");
    expect(html).toContain("IGST @ 5%");
    expect(html).toContain("s.15");
    expect(html).toContain("Rupees Eighty Eight Thousand Two Hundred Only");
    expect(html).not.toContain("<script>alert");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("Sarees &lt;b&gt;");
  });
  it("reports a dispute instead of asserting acceptance or unverified registration", () => {
    const html = invoiceHtml({ name: "Seller" }, { name: "Buyer" }, {
      ...inv, status: "disputed", dispute: { raised_on: "2026-11-04", category: "quality" },
    });
    expect(html).toContain("Dispute recorded on 2026-11-04: quality");
    expect(html).not.toMatch(/Accepted on|without objection|registered under Udyam/);
  });
  it("watermarks unapproved letters", () => {
    expect(letterHtml(biz, { name: "Shree Ram" }, { body: "Dear Sir,\n\nPlease pay.", status: "draft" }, "2026-12-12")).toContain('class="draft"');
    expect(letterHtml(biz, { name: "Shree Ram" }, { body: "Dear Sir", status: "approved", approved_at: "2026-12-10T10:00:00Z" }, "2026-12-12")).not.toContain('class="draft"');
  });
});

describe("letter header", () => {
  it("does not repeat the letterhead when the letter already starts with it", () => {
    const html = letterHtml({ name: "Utkal Handloom Weavers" }, { name: "Shree Ram" }, { body: "Utkal Handloom Weavers\nPlot 14\n\nTo,\nShree Ram", status: "draft" }, "2026-12-12");
    expect(html.match(/Utkal Handloom Weavers/g)).toHaveLength(1);
    expect(html).not.toContain('<div class="box">To');
  });
});
