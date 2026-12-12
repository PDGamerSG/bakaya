/** Field-by-field agreement between two extractions (pure; used for the second-opinion badge). */
export type Lite = { buyer_name: string; items: { qty: number; rate: number }[]; gst_rate: number | null; delivery_date: string | null; agreed_credit_days: number | null; agreed_due_date: string | null };

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9ऀ-෿]/g, "");
const sortNums = (xs: number[]) => [...xs].sort((a, b) => a - b).join(",");

export function compare(a: Lite, b: Lite) {
  const dueA = a.agreed_due_date ?? null;
  const checks: { field: string; agree: boolean }[] = [
    { field: "buyer", agree: norm(a.buyer_name).includes(norm(b.buyer_name ?? "")) || norm(b.buyer_name ?? "").includes(norm(a.buyer_name)) },
    { field: "quantities", agree: sortNums(a.items.map((i) => i.qty)) === sortNums((b.items ?? []).map((i) => i.qty)) },
    { field: "rates", agree: sortNums(a.items.map((i) => i.rate)) === sortNums((b.items ?? []).map((i) => i.rate)) },
    { field: "gst", agree: (a.gst_rate ?? null) === (b.gst_rate ?? null) },
    { field: "delivery_date", agree: (a.delivery_date ?? null) === (b.delivery_date ?? null) },
    { field: "credit", agree: (a.agreed_credit_days ?? null) === (b.agreed_credit_days ?? null) || (dueA !== null && dueA === (b.agreed_due_date ?? null)) },
  ];
  const agreed = checks.filter((c) => c.agree).length;
  const score = Math.round((100 * agreed) / checks.length);
  return { agreement: score, badge: score === 100 ? "high" : score >= 67 ? "check" : "low", mismatches: checks.filter((c) => !c.agree).map((c) => c.field) };
}
