import { describe, expect, it } from "vitest";
import { caseClock } from "@/lib/case-clock";

describe("case clock (MSMED Amendment Act 2026, as reported)", () => {
  it("counts 90 days of mediation from the reference", () => {
    const c = caseClock({ filed_on: "2026-12-12" }, "2026-12-20");
    expect(c.stage).toBe("mediation");
    expect(c.milestones[0]).toMatchObject({ id: "mediation", due: "2027-03-12", status: "upcoming", days_left: 82 });
    expect(c.next?.id).toBe("mediation");
    expect(c.caveat).toMatch(/commencement/i);
  });
  it("flags overdue mediation", () => {
    expect(caseClock({ filed_on: "2026-09-01" }, "2026-12-12").milestones[0].status).toBe("overdue");
  });
  it("runs referral 30 days after mediation ends and the award 90 days after pleadings", () => {
    const c = caseClock({ filed_on: "2026-09-01", mediation_ended_on: "2026-11-20", arbitration_referred_on: "2026-12-10", pleadings_completed_on: "2027-01-15" }, "2027-01-20");
    expect(c.milestones.find((m) => m.id === "referral")).toMatchObject({ due: "2026-12-20", status: "done" });
    expect(c.milestones.find((m) => m.id === "award")).toMatchObject({ due: "2027-04-15", status: "upcoming" });
    expect(c.stage).toBe("arbitration");
  });
  it("after a challenged award: 75% deposit and a release review at six months", () => {
    const c = caseClock({ filed_on: "2026-01-01", mediation_ended_on: "2026-03-01", pleadings_completed_on: "2026-04-01", award_on: "2026-06-20", award_amount: 300000, challenged_on: "2026-07-10" }, "2026-12-12");
    expect(c.milestones.find((m) => m.id === "deposit")?.label).toContain("₹2,25,000");
    expect(c.milestones.find((m) => m.id === "release")).toMatchObject({ due: "2027-01-10", status: "upcoming" });
  });
  it("stops at settlement", () => {
    const c = caseClock({ filed_on: "2026-12-01", settled_on: "2026-12-30" }, "2027-01-02");
    expect(c.stage).toBe("settled");
    expect(c.milestones.map((m) => m.id)).toEqual(["mediation", "settled"]);
  });
});
