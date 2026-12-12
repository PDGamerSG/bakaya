import { describe, expect, it } from "vitest";
import { baseId, experimentResults, normDays, variantFor, variantLine, VARIANTS } from "@/lib/experiments";

describe("reminder experiment", () => {
  it("assigns a stable variant per buyer, the same in every sandbox copy", () => {
    expect(variantFor(baseId("buy_shreeram_AbC123xy"))).toBe(variantFor("buy_shreeram"));
    expect(VARIANTS).toContain(variantFor("buy_x"));
    const spread = new Set(Array.from({ length: 40 }, (_, i) => variantFor(`buy_${i}`)));
    expect(spread.size).toBe(4);
  });
  it("writes the added line by code, and skips it when the data is missing", () => {
    const c = { owner: "Sabita Behera", supplier: "Utkal", normDays: 14, taxCost: 21000 };
    expect(variantLine("control", "en-IN", c)).toBeNull();
    expect(variantLine("social_norm", "hi-IN", c)?.line).toContain("14");
    expect(variantLine("loss_frame", "od-IN", c)?.line).toContain("₹21,000");
    expect(variantLine("loss_frame", "en-IN", { ...c, taxCost: null })).toBeNull();
    expect(variantLine("owner_name", "bn-IN", c)?.line).toContain("Sabita Behera");
  });
  it("derives the norm from real payment history", () => {
    expect(normDays([])).toBeNull();
    expect(normDays([{ due_date: "2026-11-01", paid_at: "2026-11-10" }, { due_date: "2026-11-01", paid_at: "2026-11-03" }, { due_date: "2026-11-01", paid_at: "2026-11-20" }])).toBe(14);
  });
  it("counts payments and replies within 7 days of a reminder", () => {
    const r = experimentResults([
      { variant: "control", buyer_id: "a", sent_on: "2026-12-01", paid_on: "2026-12-05", replied_on: null },
      { variant: "control", buyer_id: "b", sent_on: "2026-12-01", paid_on: "2026-12-20", replied_on: "2026-12-02" },
      { variant: "social_norm", buyer_id: "c", sent_on: "2026-12-01", paid_on: null, replied_on: null },
    ]);
    expect(r.find((x) => x.variant === "control")).toMatchObject({ buyers: 2, reminders: 2, paid_within_7d: 1, replied_within_7d: 1, paid_rate: 0.5 });
    expect(r.find((x) => x.variant === "owner_name")).toMatchObject({ reminders: 0, paid_rate: null });
  });
});
