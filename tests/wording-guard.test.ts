import { describe, expect, it } from "vitest";
import { acceptModelWording } from "@/lib/wording-guard";

const R = ["{AMOUNT}", "{INVOICE}", "{DUE}", "{LINK}"];
describe("model wording guard", () => {
  it("accepts wording that only uses placeholders", () => {
    expect(acceptModelWording("Invoice {INVOICE} for {AMOUNT} was due {DUE}. Pay: {LINK}. Reply STOP to stop. As per s.16 interest applies.", R).ok).toBe(true);
  });
  it("rejects wording that drops a placeholder", () => {
    expect(acceptModelWording("Please pay {AMOUNT} soon: {LINK}", R)).toEqual({ ok: false, reason: "missing {INVOICE}, {DUE}" });
  });
  it("rejects wording that states its own money or numbers", () => {
    expect(acceptModelWording("Invoice {INVOICE} {AMOUNT} due {DUE} {LINK}. Actually only ₹1 is due.", R).reason).toBe("wrote its own rupee amount");
    expect(acceptModelWording("Invoice {INVOICE} {AMOUNT} due {DUE} {LINK}. Pay 50000 now.", R).reason).toBe("wrote its own number");
  });
});
