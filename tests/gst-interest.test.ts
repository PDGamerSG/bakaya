import { expect, it } from "vitest";
import { gstOnInterest } from "@/lib/gst-interest";

it("treats received interest as GST-inclusive at the invoice rate and skips waived or untaxed", () => {
  const r = gstOnInterest([
    { number: "A/1", buyer_name: "X", gst_rate: 18, interest_settled: { received: 1180, on: "2026-09-01" } },
    { number: "A/2", buyer_name: "Y", gst_rate: 5, interest_settled: { received: 0, on: "2026-09-02" } },
    { number: "A/3", buyer_name: "Z", gst_rate: 5, interest_settled: { received: 2100, on: "2026-08-01" } },
    { number: "A/4", buyer_name: "W", gst_rate: 0, doc_type: "bill_of_supply", interest_settled: { received: 500, on: "2026-10-01" } },
  ]);
  expect(r.rows.map((x) => x.invoice)).toEqual(["A/3", "A/1", "A/4"]);
  expect(r.rows.map((x) => x.tax)).toEqual([100, 180, 0]);
  expect(r.interest).toBe(3780);
  expect(r.tax).toBe(280);
});
