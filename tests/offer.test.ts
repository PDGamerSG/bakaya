import { describe, expect, it } from "vitest";
import { offerExpired, offerMessage, offerOpen, splitOfferPayment, type Offer } from "@/lib/offer-rules";

const offer: Offer = { option: "middle", principal: 88200, interest_included: 700, interest_waived: 700, amount: 88900, pay_by: "2026-12-27", made_on: "2026-12-12", status: "open" };

describe("settlement offers", () => {
  it("is open until its date, then expires", () => {
    expect(offerOpen(offer, "2026-12-27")).toBe(true);
    expect(offerOpen(offer, "2026-12-28")).toBe(false);
    expect(offerExpired(offer, "2026-12-28")).toBe(true);
    expect(offerExpired({ ...offer, status: "accepted" }, "2026-12-28")).toBe(false);
    expect(offerOpen(null, "2026-12-12")).toBe(false);
  });
  it("splits a payment into principal and interest received", () => {
    expect(splitOfferPayment(offer, 88200, 88900)).toEqual({ principal: 88200, interest_received: 700 });
    expect(splitOfferPayment({ ...offer, option: "fast", amount: 88200, interest_included: 0 }, 88200, 88200)).toEqual({ principal: 88200, interest_received: 0 });
    expect(splitOfferPayment(offer, 88200, 80000)).toBeNull();
  });
  it("writes the amount, waiver and date by code in every language", () => {
    for (const l of ["en-IN", "hi-IN", "od-IN", "bn-IN"] as const) {
      const m = offerMessage(l, { buyer: "Mahesh", supplier: "Utkal", number: "UHW/052", amount: 88900, waived: 700, payBy: "2026-12-27", link: "https://x/pay/t" });
      expect(m).toContain("88,900");
      expect(m).toContain("700");
      expect(m).toContain("2026-12-27");
    }
  });
});
