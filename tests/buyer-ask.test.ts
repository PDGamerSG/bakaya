import { describe, expect, it } from "vitest";
import { askAnswer, askTopic, type AskFacts } from "@/lib/buyer-ask-rules";

const facts: AskFacts = {
  number: "UHW/26-27/044", supplier: "Utkal Handloom Weavers", status: "unpaid", balance: 119700, total_due_now: 121037.5,
  interest_so_far: 1337.5, amount_paid: 0, due_date: "2026-12-05", upi_id: "utkal.demo@upi", early_discount: null, dispute_open: false,
};

describe("buyer questions on the pay page", () => {
  it("picks the topic in four languages, interest before balance", () => {
    expect(askTopic("kitna byaj laga hai?")).toBe("interest");
    expect(askTopic("कितना बाकी है")).toBe("balance");
    expect(askTopic("ବାକି କେତେ ଅଛି")).toBe("balance");
    expect(askTopic("শেষ তারিখ কবে")).toBe("due");
    expect(askTopic("UPI ID kya hai")).toBe("pay_how");
    expect(askTopic("maine de diya hai")).toBe("paid");
    expect(askTopic("hello")).toBe("unknown");
  });
  it("fills amounts and dates from the facts, never from the question", () => {
    const a = askAnswer("how much do I owe? it is ₹5", facts, "en-IN");
    expect(a.answer).toBe("₹1,19,700 is still due on invoice UHW/26-27/044, due on 5 December 2026.");
    expect(askAnswer("byaj kitna", facts, "hi-IN").answer).toContain("₹1,337.5");
    expect(askAnswer("anything", { ...facts, status: "paid", balance: 0 }, "bn-IN").answer).toMatch(/সম্পূর্ণ পরিশোধ/);
    expect(askAnswer("x", facts, "fr-FR").language).toBe("en-IN");
  });
});
