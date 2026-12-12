import { describe, expect, it } from "vitest";
import { buyerDate, dictionary, t } from "@/lib/buyer-i18n";

describe("buyer pages", () => {
  const en = dictionary["en-IN"];
  const placeholders = (value: string) => (value.match(/\{\w+\}/g) ?? []).sort();

  for (const lang of ["en-IN", "hi-IN", "od-IN", "bn-IN"] as const) {
    it(`has every label and placeholder in ${lang}`, () => {
      const labels = dictionary[lang];
      expect(Object.keys(labels).sort()).toEqual(Object.keys(en).sort());
      for (const [key, value] of Object.entries(labels)) {
        expect(value.trim(), key).not.toBe("");
        expect(placeholders(value), key).toEqual(placeholders(en[key as keyof typeof en]));
      }
    });

    it(`substitutes amounts, dates and numeric values in ${lang}`, () => {
      const message = t(lang, "early", { date: "2026-12-10", pct: 2, amount: "₹1,020.50" });
      for (const value of ["2026-12-10", "2%", "₹1,020.50"]) expect(message).toContain(value);
      expect(message).not.toContain("{");
    });
  }

  it("uses English for unknown languages including object keys", () => {
    for (const lang of ["fr", "", "constructor", "__proto__"]) {
      expect(t(lang, "principal")).toBe("Remaining principal");
    }
  });

  it("keeps supplied text literal", () => {
    expect(t("en-IN", "qr", { amount: "₹5", supplier: "$& {amount}" })).toBe("UPI QR code to pay ₹5 to $& {amount}");
  });

  it("uses the Odia calendar labels for the business date", () => {
    expect(buyerDate("od-IN", "2026-12-13")).toMatch(/[\u0B00-\u0B7F]/);
  });
});

it("displays response timestamps in India without moving invoice dates", () => {
  expect(buyerDate("hi-IN", "2026-12-13")).toBe("13 दिसंबर 2026");
  expect(buyerDate("en-IN", "2026-12-13T18:31:00Z", true)).toBe("14 Dec 2026, 00:01 IST");
});
