import { describe, expect, it } from "vitest";
import { suggestTds, tdsLabel } from "@/lib/tds";

describe("TDS", () => {
  it("spots a 0.1% goods TDS on the taxable value", () => {
    // ₹1,44,900 taxable + 5% GST = ₹1,52,145; 0.1% of taxable = ₹144.90
    expect(suggestTds(152145, 152000.1, 144900)).toEqual({ kind: "goods", pct: 0.1, amount: 144.9 });
  });
  it("spots 2% GST TDS on a government contract", () => {
    expect(suggestTds(118000, 116000, 100000)).toMatchObject({ kind: "contract2", pct: 2 });
  });
  it("ignores ordinary part payments and exact payments", () => {
    expect(suggestTds(100000, 60000, 95238)).toBeNull();
    expect(suggestTds(100000, 100000, 95238)).toBeNull();
  });
  it("labels kinds", () => {
    expect(tdsLabel("goods")).toBe("TDS on purchase of goods");
    expect(tdsLabel(undefined)).toBe("TDS deducted by the buyer");
  });
});
