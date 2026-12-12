import { describe, expect, it } from "vitest";
import { activityFilter, activityLine, activitySummary, indiaDay, type AuditRow } from "@/lib/activity";
import { ActivityQuery, ReplyBody } from "@/lib/schemas";

const at = "2026-12-12T18:30:00Z";
const entry = (action: string, fields: Partial<AuditRow> = {}) =>
  activityLine({ id: 1, at, action, detail: null, ...fields });

describe("ledger activity", () => {
  const actions = {
    Messages: "reminder.sent reminder.deadline message.sent document.sent reply.received whatsapp.opt_in whatsapp.opt_out whatsapp.unknown_sender whatsapp.media_received",
    Calls: "call.started call.turn call.ended call.pay_link_sent call.paid_during_call contact_stopped human_callback_requested",
    Payments: "invoice.paid invoice.part_paid invoice.credited payment.reconciled payment.claimed_by_buyer payment_link.created settlement.offered settlement.withdrawn settlement.expired settlement.accepted portal.paid",
    Promises: "partial_payment.offered promise_to_pay promise.broken plan.agreed negotiation.proposed negotiation.accepted",
    Disputes: "dispute.opened dispute.escalated dispute.resumed dispute.withdrawn dispute.credit_note balance.disputed",
    Legal: "letter.drafted letter.edited letter.approved packet.generated odr.application_prepared odr.case_updated",
    Other: "business.created buyer.created buyer.credit_terms buyer.risk_checked invoice.created invoice.imported invoices.imported negotiation.limits_set statement.created balance.confirmed einvoice.checked portal.link_created portal.link_rotated voice.cloned voice.deleted voice_note.transcribed voice_note.extracted photo.extracted cron.tick clock.moved step.ready lab.audit_tamper",
  };

  for (const [kind, keys] of Object.entries(actions)) {
    it.each(keys.split(" "))("describes %s in plain language", (action) => {
      const row = entry(action);
      expect(row.kind).toBe(kind);
      expect(row.line).not.toBe(entry("unknown").line);
      expect(row.line).toMatch(/^[A-Z][^._]+ /);
      expect(row.line).not.toContain(action);
      if (row.kind !== "Other") expect(activityFilter(row.kind).actions).toContain(action);
    });
  }

  it("keeps unknown action names and internal details out of the feed", () => {
    for (const name of ["new.raw_key", "constructor", "__proto__"]) {
      expect(entry(name)).toMatchObject({ kind: "Other", line: "Ledger activity recorded" });
    }
  });

  it("keeps the event instant, buyer, invoice and bounded excerpt", () => {
    const reminder = entry("reminder.sent", {
      buyer_id: "b", buyer_name: "Weavers", invoice_id: "i", invoice_number: "INV/07", invoice_total: 4599.5,
      detail: { stage: "due_day_reminder", delivery: "simulated" }, language: "hi-IN", body: "  नमस्ते\n" + "a".repeat(150),
    });
    expect(reminder).toMatchObject({
      at, buyer_name: "Weavers", invoice_number: "INV/07", amount: 4599.5, line: "Due date reminder simulated in Hindi",
    });
    expect(reminder.excerpt).toMatch(/^नमस्ते a+…$/);
    expect(reminder.excerpt).toHaveLength(124);
    expect(indiaDay(at)).toBe("2026-12-13");
    expect(indiaDay("2026-12-12T18:29:59Z")).toBe("2026-12-12");
  });

  it("distinguishes a ready follow-up from a completed action", () => {
    for (const stage of ["voice_call", "demand_letter", "odr_packet"]) {
      const row = entry("step.ready", { detail: { stage } });
      expect(row.line).toMatch(/^Ready to /);
      expect(activityFilter(stage === "voice_call" ? "Calls" : "Legal").stages).toContain(stage);
    }
    expect(activitySummary([entry("step.ready"), entry("promise.broken")])).toBe("1 missed promise · 1 follow-up ready for review");
  });

  it("counts a combined reminder once and treats a dated reply as a promise", () => {
    const combined = entry("reminder.sent", { combined: "group", language: "hi-IN" });
    const reply = entry("reply.received", { detail: { intent: "promise_to_pay", promise_date: "2026-12-24" } });
    expect(reply.line).toContain("24 Dec 2026");
    expect(activityFilter("Promises").intents).toContain("promise_to_pay");
    expect(activitySummary([
      combined, { ...combined, id: 2 }, entry("reminder.deadline", { language: "bn-IN" }),
      reply, entry("invoice.part_paid", { detail: { amount: 50000 }, invoice_total: 80000 }),
    ])).toBe("2 reminders in Hindi and Bengali · 1 promise · ₹50,000 received");
  });

  it("excludes invoices, skipped reminders, claims, credits and duplicate receipts from totals", () => {
    for (const detail of [{ delivery: "failed" }, { delivery: "skipped" }, { stage: "invoice_sent" }]) {
      expect(entry("reminder.sent", { detail }).reminder).toBeNull();
    }
    for (const action of ["payment.claimed_by_buyer", "payment.reconciled", "portal.paid", "invoice.credited", "call.paid_during_call"]) {
      expect(entry(action, { detail: { amount: 20 } }).received).toBe(0);
    }
    for (const method of ["credit_note", "early_discount", "imported"]) {
      expect(entry("invoice.paid", { detail: { method, amount: 50 } }).received).toBe(0);
    }
    expect(activitySummary([
      entry("invoice.paid", { detail: { amount: 600.25 } }),
      entry("settlement.accepted", { detail: { amount: 620.5, received: 20.25 } }),
    ])).toBe("₹620.50 received");
    expect(activitySummary([])).toMatch(/No new activity/);
  });

  it("shows the balance requested by the reminder, not the original total or a deadline cost", () => {
    const invoice_total = 100000;
    expect(entry("reminder.sent", { invoice_total, detail: { amount: 60000 } }).amount).toBe(60000);
    expect(entry("reminder.deadline", { invoice_total, detail: { amount: 3000, balance: 60000 } }).amount).toBe(60000);
  });

  it("distinguishes missed instalments from missed promises in the clock summary", () => {
    const missed = entry("promise.broken", { detail: { kind: "instalment" } });
    expect(missed.line).toBe("Instalment missed");
    expect(activitySummary([missed, entry("promise.broken")])).toBe("1 missed promise · 1 missed instalment");
  });

  it("keeps payment URLs out of short activity excerpts", () => {
    expect(entry("reminder.sent", { body: "Pay here https://example.test/pay/private-token" }).excerpt).toBe("Pay here [link]");
  });

  it("keeps inbox replies on the rules classifier and accepts existing simulator requests", () => {
    expect(ReplyBody.parse({ text: " STOP ", classifier: "rules" })).toEqual({ text: "STOP", classifier: "rules" });
    expect(ReplyBody.parse({ text: "Hello" })).toEqual({ text: "Hello" });
    expect(ReplyBody.safeParse({ text: "  " }).success).toBe(false);
  });

  it("validates paging and ISO timestamps before querying the ledger", () => {
    expect(ActivityQuery.parse({})).toEqual({ limit: 50, offset: 0 });
    expect(ActivityQuery.parse({ since: at, limit: "5", offset: "2" })).toEqual({ since: at, limit: 5, offset: 2 });
    for (const query of [{ limit: 0 }, { limit: 251 }, { offset: -1 }, { since: "last week" }, { kind: "raw" }]) {
      expect(ActivityQuery.safeParse(query).success).toBe(false);
    }
  });
});
