import { describe, expect, it } from "vitest";
import { callBlockReason } from "@/lib/ladder";
import { round2, settlement, statutoryInterest } from "@/lib/legal";
import { demoInvoices } from "@/lib/seed-data";
import { callOpening, collectionVars, LANGS, paymentLines } from "@/lib/templates";
import { renderReminder } from "@/lib/wording-guard";

const today = "2026-12-13";
const sutra = demoInvoices("biz_utkal", today).find((i) => i.buyer === "buy_sutra" && i.number.endsWith("/022"))!;

describe("invoice settlement", () => {
  it("stops interest on Sutra's ₹80,000 after five days and accrues on the rest through today", () => {
    const account = settlement(sutra, today);
    const paid = statutoryInterest(80000, sutra.due_date, "2026-10-05");
    const outstanding = statutoryInterest(107425, sutra.due_date, today);
    expect(account).toMatchObject({
      total: 187425, cash_received: 80000, credited: 0, remaining_principal: 107425,
      interest_so_far: round2(paid.interest + outstanding.interest),
      last_payment: { amount: 80000, date: "2026-10-05" },
    });
    expect(account.interest.totalDue).toBe(round2(107425 + account.interest_so_far));
    expect(paymentLines(account.payments)).toEqual(["Payment received on 2026-10-05 for ₹80,000."]);
  });

  it("excludes future receipts from an earlier statement", () => {
    expect(settlement(sutra, sutra.due_date)).toMatchObject({
      remaining_principal: 187425, cash_received: 0, last_payment: null, interest_so_far: 0,
    });
  });

  it("reduces principal and interest for credit notes without counting them as cash", () => {
    const credit = { amount: 20000, method: "credit_note", date: sutra.due_date };
    const account = settlement({ ...sutra, payments: [...sutra.payments, credit] }, today);
    expect(account).toMatchObject({ remaining_principal: 87425, cash_received: 80000, credited: 20000, last_payment: { amount: 80000 } });
    expect(account.interest_so_far).toBe(settlement({ ...sutra, total: 167425 }, today).interest_so_far);
    expect(paymentLines([credit])[0]).toContain("Credit note");
  });

  it("honours credits and imported receipts already recorded before their synthetic due date", () => {
    const payments = ["credit_note", "imported"].map((method) => ({ amount: 500, date: sutra.due_date, method }));
    expect(settlement({ ...sutra, payments }, "2026-09-01")).toMatchObject({ remaining_principal: 186425, cash_received: 500, credited: 500 });
  });

  it("counts a discount separately even when it closes the invoice on the payment date", () => {
    const payments = [{ amount: 980.25, date: "2026-09-10" }, { amount: 20, date: "2026-09-10", method: "early_discount" }];
    expect(settlement({ total: 1000.25, due_date: sutra.due_date, payments }, today)).toMatchObject({
      remaining_principal: 0, cash_received: 980.25, credited: 20, interest_so_far: 0,
      last_payment: { amount: 980.25, date: "2026-09-10" },
    });
  });

  it("acknowledges the final transfer, even when two transfers share a date", () => {
    const payments = [...sutra.payments, { amount: 10000, date: today }, { amount: 97425, date: today }];
    const account = settlement({ ...sutra, status: "paid", payments, paid_amount: 187425 }, today);
    expect(account.remaining_principal).toBe(0);
    expect(account.last_payment).toEqual({ amount: 97425, date: today });
    expect(account.cash_received).toBe(187425);
    expect(account.interest_so_far).toBeGreaterThan(0);
  });

  it("supports paid invoices from before the payment ledger", () => {
    expect(settlement({ total: 100, due_date: today, status: "paid", paid_at: today, payments: [] }, today))
      .toMatchObject({ cash_received: 100, remaining_principal: 0, last_payment: { amount: 100, date: today } });
  });
});

describe("Sutra Retail collection wording", () => {
  const vars = { ...collectionVars(sutra, settlement(sutra, today), "Nisha", "Utkal"), link: "https://example.org/pay" };
  for (const { code } of LANGS) {
    it(`quotes ₹1,07,425 in the ${code} call and firm reminder`, () => {
      const reminder = renderReminder(null, "firm_reminder", code, vars);
      for (const text of [callOpening(code, vars), callOpening(code, { ...vars, owner: "Asha" }), reminder.body]) {
        expect(text).toContain("₹1,07,425");
        expect(text).not.toContain("₹1,87,425");
      }
    });
  }
});

describe("manual call eligibility", () => {
  it("blocks STOP on this invoice or the buyer, disputes, future promises and zero balances", () => {
    expect(callBlockReason({ ...sutra, status: "stopped" }, 100, today, null)).toMatch(/stop/);
    expect(callBlockReason(sutra, 100, today, "withdrawn: STOP")).toMatch(/stop/);
    expect(callBlockReason({ ...sutra, dispute: { status: "open" } }, 100, today, null)).toMatch(/dispute/);
    expect(callBlockReason({ ...sutra, status: "disputed" }, 100, today, null)).toMatch(/dispute/);
    expect(callBlockReason({ ...sutra, promise_date: "2026-12-14" }, 100, today, null)).toContain("2026-12-14");
    expect(callBlockReason(sutra, 0, today, null)).toMatch(/settled/);
    expect(callBlockReason({ ...sutra, status: "paid" }, 100, today, null)).toMatch(/settled/);
    expect(callBlockReason({ ...sutra, promise_date: today }, 100, today, null)).toBeNull();
  });
});
