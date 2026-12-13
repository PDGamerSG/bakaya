import { describe, expect, it } from "vitest";
import { checklistText, logCsv, preflight } from "@/lib/odr-bundle-rules";

const base = { udyam_no: "UDYAM-OD-19-0012345", eligible: true, eligibility_flags: [], application_invoice_numbers: ["A/1", "A/2"],
  invoices: [{ number: "A/1", invoice_date: "2026-05-01", disputed: false, letter_approved: true }, { number: "A/2", invoice_date: "2026-06-01", disputed: false, letter_approved: true }] };

describe("ODR filing bundle", () => {
  it("passes the hard checks for a clean case and still asks for proof of delivery", () => {
    const c = preflight(base);
    expect(c.filter((x) => x.ok === false)).toEqual([]);
    expect(c.some((x) => /proof of delivery/.test(x.text) && x.ok === null)).toBe(true);
  });
  it("flags a missing Udyam number, mismatched invoice numbers and disputes", () => {
    const c = preflight({ ...base, udyam_no: null, application_invoice_numbers: ["A/1"], invoices: [{ ...base.invoices[0], disputed: true }, base.invoices[1]] });
    const bad = c.filter((x) => x.ok === false).map((x) => x.text).join(" | ");
    expect(bad).toMatch(/Udyam/);
    expect(bad).toMatch(/differ/);
    expect(bad).toMatch(/Disputes recorded on A\/1/);
  });
  it("writes a safe CSV log and a readable checklist", () => {
    expect(logCsv([{ at: "2026-12-01", invoice: "A/1", channel: "whatsapp", direction: "out", text: "=HYPERLINK(1)" }])).toContain(`"'=HYPERLINK(1)"`);
    expect(checklistText("T", preflight(base), ["01-odr-application.html"])).toMatch(/\[x\] Udyam number on record/);
  });
});

describe("Udyam registration date", () => {
  it("flags invoices that predate registration and passes when none do", async () => {
    const { supplyBeforeUdyam } = await import("@/lib/legal");
    expect(supplyBeforeUdyam(null, [{ number: "A", invoice_date: "2021-01-01" }])).toEqual({ known: false, before: [] });
    expect(supplyBeforeUdyam("2021-03-15", [{ number: "A", invoice_date: "2021-01-01" }, { number: "B", invoice_date: "2021-04-01" }]).before).toEqual(["A"]);
    const c = preflight({ ...base, udyam_registered_on: "2026-05-15" });
    expect(c.find((x) => /predate your Udyam/.test(x.text))?.ok).toBe(false);
    expect(preflight({ ...base, udyam_registered_on: "2021-03-15" }).some((x) => /after your Udyam registration/.test(x.text) && x.ok)).toBe(true);
  });
});
