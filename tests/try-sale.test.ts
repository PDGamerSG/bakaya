import { describe, expect, it } from "vitest";
import { extractByRules } from "@/lib/extract-rules";
import { previewSale, TRY_SAMPLES } from "@/lib/try-sale";

const today = "2026-12-13";
const read = (t: string) => extractByRules({ transcript: t, language: null, today, buyers: [], defaultGst: 5 });

describe("landing try-it preview", () => {
  it("every sample sentence is readable without a model key", () => {
    for (const s of TRY_SAMPLES) {
      const x = read(s.text);
      expect(x.buyer_name, s.label).not.toBe("");
      expect(x.items.length, s.label).toBe(1);
      expect(previewSale(x, today), s.label).not.toBeNull();
    }
  });

  it("computes totals, the s.15 cap and interest in code", () => {
    const p = previewSale(read("Puri Saree Emporium ko 60 cotton saree 950 rate pe, GST 5%, 60 din ka udhaar"), today)!;
    expect(p.subtotal).toBe(57000);
    expect(p.gst_amount).toBe(2850);
    expect(p.total).toBe(59850);
    expect(p.capped).toBe(true); // 60 days agreed, the law caps it at 45
    expect(p.due_date).toBe("2027-01-27");
    expect(p.interest.map((i) => i.days_late)).toEqual([30, 60, 90]);
    expect(p.interest[0].interest).toBeGreaterThan(0);
    expect(p.interest[2].interest).toBeGreaterThan(p.interest[0].interest);
    expect(p.reminders.map((r) => r.lang)).toEqual(["od-IN", "hi-IN", "bn-IN", "en-IN"]);
    expect(p.reminders.every((r) => r.text.includes("59,850"))).toBe(true);
  });

  it("returns nothing when no item was read", () => {
    expect(previewSale(read("hello there"), today)).toBeNull();
  });
});
