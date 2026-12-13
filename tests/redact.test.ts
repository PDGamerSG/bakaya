import { describe, expect, it } from "vitest";
import { redact, restore } from "@/lib/redact";

describe("personal data never reaches the model", () => {
  it("masks phones, emails, UPI IDs, PAN and Aadhaar-like numbers but keeps business facts", () => {
    const t = "Call Mahesh on +91 98765 43210 or mahesh@shreeram.in, UPI shreeram@okhdfc, PAN ABCDE1234F, Aadhaar 1234 5678 9012. GSTIN 24AAACS1234B1Z6, invoice UHW/26-27/041 for ₹2,33,100, 120 sarees at 1850.";
    const r = redact(t);
    expect(r.text).not.toMatch(/98765|mahesh@|shreeram@okhdfc|ABCDE1234F|1234 5678 9012/);
    expect(r.text).toContain("24AAACS1234B1Z6");
    expect(r.text).toContain("UHW/26-27/041");
    expect(r.text).toContain("₹2,33,100");
    expect(r.counts).toMatchObject({ PHONE: 1, EMAIL: 1, UPI: 1, PAN: 1, AADHAAR: 1 });
  });
  it("puts the values back into the model's answer", () => {
    const r = redact("Ring 9876543210 about it");
    const ph = [...r.map.keys()][0];
    expect(restore({ reply: `I will ring ${ph}.`, list: [ph] }, r.map)).toEqual({ reply: "I will ring 9876543210.", list: ["9876543210"] });
  });
  it("leaves text without personal data unchanged", () => {
    const t = "Puri Saree Emporium ko 40 Bomkai saree 6200 rate pe, GST 5%";
    expect(redact(t).text).toBe(t);
  });
});
