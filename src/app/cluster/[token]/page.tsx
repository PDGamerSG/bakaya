import { ArrowUpRight, UsersRound } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { clusterView } from "@/lib/cluster-data";
import { inr } from "@/lib/util";

export const metadata: Metadata = {
  title: "Association receivables",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export const dynamic = "force-dynamic";

const card = "min-w-0 rounded-[20px] border border-border bg-surface p-5 md:p-6";
const heading = "text-[19px] font-medium tracking-[-0.025em] text-ink";
const note = "mt-1 text-[13px] leading-relaxed text-ink-soft";
const table = "w-full text-right text-[14px] figures [&_th]:font-medium [&_th]:text-ink-soft [&_tr]:border-b [&_tr]:border-border [&_tbody_tr:last-child]:border-0 [&_tr>*]:py-3 [&_tr>*+*]:pl-5 [&_tr>*:first-child]:text-left";
const money = (amount: number) => `₹${inr(amount)}`;

export default async function ClusterPage({ params }: PageProps<"/cluster/[token]">) {
  const { token } = await params;
  const data = await clusterView(token);
  if (!data) notFound();
  const { members, totals, camp_candidates } = data;
  const lateBuyers = data.buyers.filter((b) => b.avg_days_late > 0);
  const date = new Date(data.as_of).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <main className="mx-auto w-full max-w-6xl space-y-5 px-4 py-8 text-ink sm:px-6 md:py-14">
      <Logo />
      <header className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-ink-soft">
          <span className="inline-flex items-center gap-2 font-medium text-khata"><UsersRound className="size-4" /> {data.district} district · {members.length} {members.length === 1 ? "member" : "members"}</span>
          <span>Read only · {date}</span>
        </div>
        <h1 className="mt-4 text-[34px] leading-tight font-medium tracking-[-0.045em] md:text-[44px]">{data.name}</h1>
        <p className="mt-2 text-[14px] leading-relaxed text-ink-soft">Only members who opted in. Amounts are totals; a buyer is named only when 3 or more members report it.</p>
      </header>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        {[
          ["Open balance", money(totals.open)], ["Overdue · s.15", money(totals.overdue)],
          ["Past 45 days", money(totals.past_45)], ["Interest so far", money(totals.interest_so_far)],
          ["ODR-ready invoices", totals.odr_ready],
        ].map(([label, value], index) => (
          <div key={label} className={`rounded-2xl border p-4 ${index ? "border-border bg-surface" : "col-span-2 border-transparent bg-khata-deep text-white lg:col-span-1"}`}>
            <dt className={`text-[13px] ${index ? "text-ink-soft" : "text-white/80"}`}>{label}</dt>
            <dd className="mt-2 text-[21px] font-medium tracking-[-0.04em] wrap-anywhere figures">{value}</dd>
          </div>
        ))}
      </dl>
      <section className={card}>
        <h2 className={heading}>Dues by member</h2>
        <p className={note}>Overdue amounts use each invoice’s due date. The 45 days run from acceptance. Interest is shown separately.</p>
        {members.length ? (
          <div tabIndex={0} className="mt-3 overflow-x-auto">
            <table aria-label="Dues by member" className={`${table} min-w-[760px]`}>
              <thead><tr><th>Member</th><th>Open</th><th>Overdue</th><th>Past 45 days</th><th>Interest</th><th>ODR-ready</th></tr></thead>
              <tbody>
                {members.map((m, i) => (
                  <tr key={i}>
                    <td className="font-medium">{m.name}</td><td>{money(m.open)}</td><td>{money(m.overdue)}</td>
                    <td className={m.past_45 ? "font-medium text-khata" : ""}>{money(m.past_45)}</td>
                    <td>{money(m.interest_so_far)}</td><td>{m.odr_ready}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className={note}>No members are sharing totals.</p>}
      </section>
      <div className="grid items-start gap-5 lg:grid-cols-[1.6fr_1fr]">
        <section className={card}>
          <h2 className={heading}>Buyers late to many members</h2>
          <p className={note}>Matched by GSTIN. Totals cover all open balances. Days late are averaged across overdue invoices only.</p>
          {lateBuyers.length ? (
            <div tabIndex={0} className="mt-3 overflow-x-auto">
              <table aria-label="Buyers with overdue invoices" className={`${table} min-w-[475px]`}>
                <thead><tr><th>Buyer</th><th>Members owed</th><th>Total owed</th><th>Avg. days late</th></tr></thead>
                <tbody>
                  {lateBuyers.map((b, i) => (
                    <tr key={i}>
                      <td className={b.members_owed >= 3 ? "font-medium" : "text-ink-soft"}>{b.name}</td>
                      <td>{b.members_owed}</td><td>{money(b.total_owed)}</td><td>{b.avg_days_late}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className={note}>No overdue buyers with a GSTIN.</p>}
        </section>
        <section className={card}>
          <h2 className={heading}>Group filing camp</h2>
          <p className={note}>ODR-ready means an overdue invoice has reached the filing packet step or is more than 30 days late. Review eligibility and documents before filing.</p>
          {camp_candidates.length ? (
            <ul className="my-3 divide-y divide-border">
              {camp_candidates.map((m, i) => (
                <li key={i} className="flex items-center justify-between gap-3 py-3 text-[14px]">
                  <span>{m.name}</span>
                  <span className="shrink-0 rounded-full bg-paper-2 px-3 py-1 text-[12px] font-medium text-khata-deep figures">{m.odr_ready} {m.odr_ready === 1 ? "case" : "cases"}</span>
                </li>
              ))}
            </ul>
          ) : <p className="my-4 text-[14px] text-ink-soft">No invoices are ready for review.</p>}
          <div className="flex flex-wrap items-center gap-4 text-[13px] font-medium">
            <a href="https://odr.msme.gov.in" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-khata px-4 py-2.5 text-white hover:bg-khata-deep">
              MSME ODR portal <ArrowUpRight className="size-4" />
            </a>
            <a href="https://samadhaan.msme.gov.in" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-khata hover:underline">
              Samadhaan <ArrowUpRight className="size-4" />
            </a>
          </div>
          <p className={note}>Use the MSME ODR portal for new cases. Bakaya does not file them for you.</p>
        </section>
      </div>
    </main>
  );
}
