import { describe, expect, it } from "vitest";
import { mergeThread, type Call, type Message } from "@/lib/thread";
import type { AuditRow } from "@/lib/activity";

const invoice = { invoice_id: "inv1", invoice_number: "UHW/1" };
const at = "2026-12-13T10:00:00Z";
const message: Message = {
  ...invoice, at, id: "msg1", direction: "out", language: "hi-IN",
  body: "नमस्ते", body_en: "Hello", delivery: "simulated", combined: null,
};
const call: Call = {
  ...invoice, id: "call1", at: "2026-12-13T11:00:00Z", turns: [{ role: "buyer", text: "I will pay tomorrow" }],
  status: "ended", outcome: "promise_to_pay", promise_date: "2026-12-14",
};
const receipt: AuditRow = {
  ...invoice, id: 7, at: "2026-12-14T11:00:00Z", action: "invoice.part_paid", detail: { amount: 1000 },
};

describe("buyer thread", () => {
  it("merges multiple invoices by time, preserving translations, transcripts and actual receipts", () => {
    const items = mergeThread([
      { ...message, id: "msg2", invoice_id: "inv2", invoice_number: "UHW/2", at: "2026-12-13T17:00:00+05:30" },
      message,
    ], [call], [receipt, { ...receipt, action: "payment.reconciled" }, { ...receipt, detail: { amount: 10, method: "early_discount" } }]);
    expect(items.map((i) => i.id)).toEqual(["msg1", "call1", "msg2", "payment-7"]);
    expect(items[0]).toMatchObject({ body: "नमस्ते", body_en: "Hello", intent: null });
    expect(items[1]).toMatchObject({ type: "call", turns: call.turns, intent: "Promised by 14 Dec 2026" });
    expect(items[3]).toMatchObject({ type: "payment", amount: 1000, partial: true });
  });

  it("shows only the extra interest received on settlement, excluding waived interest", () => {
    const settled = { ...receipt, id: 8, action: "settlement.accepted", detail: { amount: 1050, received: 50 } };
    expect(mergeThread([], [], [{ ...receipt, action: "invoice.paid" }, settled])).toMatchObject([
      { type: "payment", amount: 1000, interest: false },
      { type: "payment", amount: 50, interest: true },
    ]);
    expect(mergeThread([], [], [{ ...settled, detail: { amount: 1000, received: 0 } }])).toEqual([]);
  });

  it("matches classifications to the inbound message only and never treats a claim as cash", () => {
    const inbound = { ...message, direction: "in" as const, body_en: null };
    const intents = ["promise_to_pay", "dispute", "stop", "already_paid"];
    const messages = intents.map((intent) => ({ ...inbound, id: intent }));
    const events = intents.map((intent, id) => ({
      ...invoice, id, at, message_id: intent, action: "reply.received", detail: { intent, promise_date: "2026-12-24" },
    }));
    const items = mergeThread([...messages, message, { ...inbound, id: "unclassified" }], [], events.reverse());
    expect(items.map((i) => i.type === "message" && i.intent)).toEqual([
      "Promised by 24 Dec 2026", "Dispute", "STOP", "Says paid · check bank", null, null,
    ]);
  });

  it("displays a combined message once and retains independent messages with the same text", () => {
    const combined = { ...message, combined: "group" };
    expect(mergeThread([combined, { ...combined, id: "msg2", invoice_id: "inv2" }, { ...message, id: "msg3" }], [], [])).toHaveLength(2);
    expect(mergeThread([], [], [])).toEqual([]);
  });
});
