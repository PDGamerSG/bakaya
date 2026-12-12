import { describe, expect, it } from "vitest";
import { buildDraft, draftText, readConfirm } from "@/lib/owner-chat-rules";

const x = { buyer_name: "Puri Saree Emporium", buyer_match_id: "buy_puri", buyer_language: "od-IN", items: [{ description: "Bomkai saree", qty: 40, unit: "pcs", rate: 6200 }], gst_rate: 5, delivery_date: null, agreed_due_date: null, agreed_credit_days: 30 };

describe("owner chat", () => {
  it("reads yes and no in four languages", () => {
    for (const y of ["haan", "HAAN", "yes", "हाँ", "ହଁ", "হ্যাঁ", "1"]) expect(readConfirm(y), y).toBe("yes");
    for (const n of ["nahi", "NO", "नहीं", "ନା", "না", "2"]) expect(readConfirm(n), n).toBe("no");
    expect(readConfirm("haan bhai 40 saree aur bhejo")).toBeNull();
  });

  it("builds a draft with code-computed totals and the s.15 due date", () => {
    const d = buildDraft(x, { today: "2026-12-13", hasGstin: true, transcript: "t" })!;
    expect(d.subtotal).toBe(248000);
    expect(d.total).toBe(260400);
    expect(d.due_date).toBe("2027-01-12");
    expect(draftText(d, "en-IN")).toMatch(/₹2,60,400.*HAAN/);
    expect(draftText(d, "hi-IN")).toMatch(/Puri Saree Emporium के लिए invoice/);
  });

  it("caps agreed credit at 45 days and refuses drafts without items or buyer", () => {
    expect(buildDraft({ ...x, agreed_credit_days: 90 }, { today: "2026-12-13", hasGstin: true, transcript: "t" })!.due_date).toBe("2027-01-27");
    expect(buildDraft({ ...x, items: [] }, { today: "2026-12-13", hasGstin: true, transcript: "t" })).toBeNull();
    expect(buildDraft({ ...x, buyer_name: "" }, { today: "2026-12-13", hasGstin: true, transcript: "t" })).toBeNull();
  });
});
