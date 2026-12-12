import { describe, expect, it } from "vitest";
import { extractByRules } from "@/lib/extract-rules";

const buyers = [
  { id: "buy_puri", name: "Puri Saree Emporium" },
  { id: "buy_shreeram", name: "Shree Ram Textiles" },
];
const base = { today: "2026-12-12", buyers, defaultGst: 5, language: null };

describe("rules-based extraction (no model key)", () => {
  it("reads quantity, item, rate, GST, credit days and an existing buyer", () => {
    const x = extractByRules({
      ...base,
      transcript: "Sold 40 Bomkai silk sarees to Puri Saree Emporium at 6400 each, GST 5 percent, payment in 30 days",
    });
    expect(x.buyer_match_id).toBe("buy_puri");
    expect(x.buyer_name).toBe("Puri Saree Emporium");
    expect(x.items).toEqual([{ description: "Bomkai silk sarees", qty: 40, unit: "pcs", rate: 6400 }]);
    expect(x.gst_rate).toBe(5);
    expect(x.agreed_credit_days).toBe(30);
    expect(x.clarifying_question).toBeNull();
  });

  it("matches a buyer by a partial name and handles rupee signs, commas and units", () => {
    const x = extractByRules({ ...base, transcript: "80 metre khandua silk to shree ram @ ₹1,250 per metre, 18% GST" });
    expect(x.buyer_match_id).toBe("buy_shreeram");
    expect(x.items[0]).toMatchObject({ qty: 80, unit: "m", rate: 1250 });
    expect(x.gst_rate).toBe(18);
  });

  it("keeps a new buyer's name when nobody matches", () => {
    const x = extractByRules({ ...base, transcript: "Sold 12 steel brackets to Eastern Steel Structures at 900 each" });
    expect(x.buyer_match_id).toBeNull();
    expect(x.buyer_name).toBe("Eastern Steel Structures");
    expect(x.items[0]).toMatchObject({ description: "steel brackets", qty: 12, rate: 900 });
    expect(x.gst_rate).toBeNull();
  });

  it("reads lakh and thousand amounts and Indian-script digits", () => {
    const x = extractByRules({ ...base, transcript: "Puri Saree Emporium ko ୨୫ sarees 1.5 lakh total, 2 hazaar ka transport bhi nahi" });
    expect(x.buyer_match_id).toBe("buy_puri");
    expect(x.stated_total).toBe(150000);
  });

  it("asks a question instead of guessing when the rate is missing", () => {
    const x = extractByRules({ ...base, transcript: "Sent 20 dupattas to Shree Ram Textiles" });
    expect(x.items).toEqual([]);
    expect(x.clarifying_question).toMatch(/rate|price/i);
  });

  it("reads 'credit of 45 days' and a delivery of yesterday", () => {
    const x = extractByRules({ ...base, transcript: "Delivered yesterday 10 sarees at 2000 each to Puri Saree Emporium, credit of 45 days" });
    expect(x.delivery_date).toBe("2026-12-11");
    expect(x.agreed_credit_days).toBe(45);
  });
});
