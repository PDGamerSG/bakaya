import { describe, expect, it } from "vitest";
import { sniffMime } from "@/lib/attachment-rules";
import { preflight } from "@/lib/odr-bundle-rules";

describe("proof-of-delivery attachments", () => {
  it("checks the file type from its bytes", () => {
    expect(sniffMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(sniffMime(new TextEncoder().encode("%PDF-1.7"))).toBe("application/pdf");
    expect(sniffMime(new TextEncoder().encode("<html><script>"))).toBeNull();
    expect(sniffMime(new TextEncoder().encode("MZ\x90\x00"))).toBeNull();
  });
  it("the filing checklist passes when every invoice has proof", () => {
    const base = { udyam_no: "U", udyam_registered_on: "2021-01-01", eligible: true, eligibility_flags: [], application_invoice_numbers: ["A"] };
    expect(preflight({ ...base, invoices: [{ number: "A", invoice_date: "2026-01-01", disputed: false, letter_approved: true, proof: true }] }).some((c) => /Proof of delivery attached/.test(c.text) && c.ok)).toBe(true);
    expect(preflight({ ...base, invoices: [{ number: "A", invoice_date: "2026-01-01", disputed: false, letter_approved: true, proof: false }] }).some((c) => /Attach proof of delivery or acceptance for A/.test(c.text))).toBe(true);
  });
});
