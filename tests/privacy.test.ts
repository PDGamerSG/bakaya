import { describe, expect, it } from "vitest";
import { dataExport, erasurePlan, KEPT } from "@/lib/privacy-rules";

describe("buyer privacy rights", () => {
  it("removes contact details only, and says what it keeps and stops", () => {
    const plan = erasurePlan({ name: "Acme", gstin: "21AAAAA0000A1Z5", contact_name: "Ravi", phone: "+91 90000 10001", email: null, address: "Cuttack", portal_token: "x".repeat(24) });
    expect(plan.removed).toEqual(["contact_name", "phone", "address", "portal_token"]);
    expect(plan.removed).not.toContain("gstin");
    expect(plan.kept).toEqual(KEPT);
    expect(plan.stops).toContain("AI calls");
  });
  it("exports the buyer's own record with purpose and choices", () => {
    const d = dataExport({ supplier: "Utkal", buyer: { name: "Acme", phone: "+91 1", gstin: null, language: "hi-IN" }, invoices: [], messages: [], calls: [] });
    expect(d.controller).toMatch(/Utkal/);
    expect(d.you.phone).toBe("+91 1");
    expect(d.purpose).toMatch(/MSMED/);
    expect(d.your_choices.join(" ")).toMatch(/STOP/);
  });
});
