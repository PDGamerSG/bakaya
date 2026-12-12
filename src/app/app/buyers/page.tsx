"use client";

import { ArrowDown, ArrowUp, ArrowUpDown, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "cn";
import { Grade } from "@/components/app/buyer-actions";
import type { BuyerRow } from "@/lib/buyer-workspace";
import { fmtDate, inr, LANG_NAME } from "@/lib/client";
import { useBuyerData } from "./use-buyer-data";

const language = (b: BuyerRow) => LANG_NAME[b.language] ?? b.language;
const columns = [
  { label: "Buyer", value: (b: BuyerRow) => b.name },
  { label: "Grade", value: (b: BuyerRow) => b.grade },
  { label: "Balance", value: (b: BuyerRow) => b.balance },
  { label: "Overdue", value: (b: BuyerRow) => b.overdue },
  { label: "Oldest", value: (b: BuyerRow) => b.oldest_days_late },
  { label: "Avg. late", value: (b: BuyerRow) => b.avg_days_late },
  { label: "Kept %", value: (b: BuyerRow) => b.promises.kept_share },
  { label: "Language", value: language },
  { label: "Last contact", value: (b: BuyerRow) => b.last_contact },
];

export default function BuyersPage() {
  const { data, error, refresh } = useBuyerData<{ buyers: BuyerRow[] }>("/api/buyers");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState({ index: 2, desc: true });
  function order(index: number) {
    setSort({ index, desc: index === sort.index ? !sort.desc : index >= 2 && index !== 7 });
  }
  const search = query.trim().toLowerCase();
  const buyers = data?.buyers.filter((b) =>
    [b.name, b.contact_name, b.phone, b.gstin, language(b)].some((v) => v?.toLowerCase().includes(search)),
  ).sort((a, b) => {
    const { value } = columns[sort.index];
    const x = value(a);
    const y = value(b);
    if (x == null || y == null) return Number(x == null) - Number(y == null);
    const comparison = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
    return sort.desc ? -comparison : comparison;
  });
  const Arrow = sort.desc ? ArrowDown : ArrowUp;

  return (
    <div className="space-y-6">
      <header>
        <p className="eyebrow">Buyers</p>
        <h1 className="mt-2 text-[32px] leading-[1.05] tracking-[-0.045em] text-ink md:text-[40px]">Buyers</h1>
        <p className="mt-2 text-[14px] text-ink-soft">Grades reflect how each buyer has paid your business.</p>
      </header>
      <section className="overflow-hidden rounded-[20px] border border-border bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 md:px-6">
          <label className="flex h-10 w-full items-center gap-2 rounded-xl border border-border px-3 focus-within:border-carbon sm:max-w-sm">
            <Search className="size-4 shrink-0 text-ink-soft" aria-hidden />
            <input type="search" aria-label="Search buyers" placeholder="Search buyer, contact, phone or GSTIN"
              className="min-w-0 flex-1 text-[14px] text-ink outline-none" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <div className="flex items-center gap-2 text-[13px] text-ink-soft xl:hidden">
            <label>Sort by <select value={sort.index} onChange={(e) => order(Number(e.target.value))} className="rounded-lg border border-border bg-surface p-1.5 text-ink">
              {columns.map((c, i) => <option key={c.label} value={i}>{c.label}</option>)}
            </select></label>
            <button type="button" aria-label={sort.desc ? "Sort ascending" : "Sort descending"} className="rounded-lg border border-border p-2" onClick={() => order(sort.index)}>
              <Arrow className="size-4" />
            </button>
          </div>
          {buyers && <span role="status" className="text-[13px] text-ink-soft">{buyers.length} {buyers.length === 1 ? "buyer" : "buyers"}</span>}
        </div>
        {!buyers?.length ? (
          <div className="border-t border-border p-8 text-center text-[14px] text-ink-soft">
            {error ? <>{error} <button onClick={refresh} className="text-carbon underline">Try again</button></> :
              !data ? "Loading buyers…" : search ? "No buyers match your search." : "No buyers yet."}
          </div>
        ) : (
          <table className="block w-full text-left text-[13px] xl:table">
            <thead className="hidden xl:table-header-group">
              <tr className="border-y border-border bg-paper/60 text-[12px] text-ink-soft">
                {columns.map((c, i) => {
                  const Icon = sort.index === i ? Arrow : ArrowUpDown;
                  return (
                    <th key={c.label} className="px-1 py-3 font-normal first:pl-5 last:pr-5" aria-sort={sort.index !== i ? "none" : sort.desc ? "descending" : "ascending"}>
                      <button type="button" onClick={() => order(i)} className={cn("flex items-center gap-1 whitespace-nowrap hover:text-ink", i >= 2 && i <= 6 && "ml-auto", i === 7 && "pl-3")}>
                        {c.label}<Icon className="size-3" aria-hidden />
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="block xl:table-row-group">
              {buyers.map((b) => (
                <tr key={b.id} className="relative grid grid-cols-2 gap-3 border-t border-border p-4 text-ink transition-colors hover:bg-paper/70 focus-within:bg-paper sm:grid-cols-4 xl:table-row xl:[&_td]:px-1 xl:[&_td]:py-4">
                  <td className="col-span-2 pr-12 sm:col-span-4 xl:pl-5!">
                    <Link href={`/app/buyers/${b.id}`} className="text-[15px] font-medium wrap-anywhere after:absolute after:inset-0 hover:text-carbon">
                      {b.name}
                    </Link>
                    <span className="block text-[12px] text-ink-soft">{b.invoice_count} {b.invoice_count === 1 ? "invoice" : "invoices"}</span>
                  </td>
                  <td className="absolute top-4 right-4 xl:static"><Grade grade={b.grade} /></td>
                  {[
                    inr(b.balance), inr(b.overdue), b.oldest_days_late ? `${b.oldest_days_late}d` : "–",
                    b.avg_days_late == null ? "–" : `${b.avg_days_late}d`,
                    b.promises.kept_share == null ? "–" : `${Math.round(b.promises.kept_share * 100)}%`,
                    language(b), fmtDate(b.last_contact),
                  ].map((value, i) => (
                    <td key={columns[i + 2].label} className={cn("figures xl:last:pr-5!", i < 5 && "xl:text-right", i === 5 && "xl:pl-4!", i === 1 && b.overdue > 0 && "text-danger")}>
                      <span className="block text-[12px] text-ink-soft xl:hidden">{columns[i + 2].label}</span>
                      {value}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="border-t border-border bg-paper/50 px-5 py-3 text-[12px] text-ink-soft">
          Oldest shows days late on open invoices. The average covers settled invoices. The percentage of promises kept excludes pending promises.
        </p>
      </section>
    </div>
  );
}
