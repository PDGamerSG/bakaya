"use client";

import NumberFlow from "@number-flow/react";
import { useId, useMemo, useState } from "react";
import { addDays, statutoryInterest } from "@/lib/legal";

const DUE = "2026-10-28";

const RULES = [
  { ref: "s.15", title: "45 days, at most", body: "The buyer pays by the agreed date, never later than 45 days from acceptance. With nothing agreed in writing, it is 15 days." },
  { ref: "s.16", title: "Interest no contract can waive", body: "Compound interest with monthly rests at three times the RBI bank rate, from the day after the due date." },
  { ref: "s.23", title: "No tax deduction for that interest", body: "The buyer cannot deduct the interest it pays you as a business expense." },
  { ref: "s.43B(h)", title: "The buyer loses the deduction itself", body: "Under the Income-tax Act, a late payment to a micro or small supplier is not deductible until it is paid." },
];

export function LawSection() {
  const [amount, setAmount] = useState(233100);
  const [days, setDays] = useState(45);
  const amountId = useId();
  const daysId = useId();

  const r = useMemo(
    () => statutoryInterest(Math.max(0, amount || 0), DUE, addDays(DUE, days)),
    [amount, days],
  );

  return (
    <section id="law" className="border-t border-ink/10 bg-paper-2/60 py-24 md:py-32">
      <div className="mx-auto max-w-[1200px] px-5 md:px-8">
        <h2 className="max-w-[40rem] font-display text-[36px] leading-[1.08] tracking-[-0.015em] text-ink md:text-[44px]">
          The MSMED Act is already on your side. Bakaya writes it down as code.
        </h2>

        <div className="mt-14 grid grid-cols-[minmax(0,1fr)] gap-12 lg:grid-cols-[1fr_1fr] lg:gap-16">
          <dl className="divide-y divide-ink/10 border-y border-ink/10">
            {RULES.map((rule) => (
              <div key={rule.ref} className="grid grid-cols-[84px_1fr] gap-4 py-5">
                <dt className="pt-0.5 font-mono text-[13px] text-khata">{rule.ref}</dt>
                <dd>
                  <p className="text-[16px] font-semibold text-ink">{rule.title}</p>
                  <p className="mt-1 text-[15px] leading-[1.6] text-ink-soft">{rule.body}</p>
                </dd>
              </div>
            ))}
          </dl>

          <div className="margin-rule rounded-[4px] bg-[#fbfcf7] py-7 pr-6 pl-10 shadow-[0_24px_50px_-34px_rgb(28_35_64/0.45)] sm:pr-8 sm:pl-12">
            <p className="text-[14px] text-ink-soft">Try it with your own invoice</p>
            <p className="mt-3 font-mono text-[15px] text-ink">A = P × (1 + 3r/12)<sup>m</sup></p>

            <div className="mt-7 grid gap-6 sm:grid-cols-2">
              <div>
                <label htmlFor={amountId} className="text-[13px] text-ink-soft">
                  Invoice amount (₹)
                </label>
                <input
                  id={amountId}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={100}
                  value={amount}
                  onChange={(e) => setAmount(Number(e.target.value))}
                  className="hand mt-1 w-full border-b border-ink/25 bg-transparent pb-1 text-[24px] text-carbon outline-none focus:border-carbon figures"
                />
              </div>
              <div>
                <label htmlFor={daysId} className="text-[13px] text-ink-soft">
                  Days past the due date: <span className="text-ink figures">{days}</span>
                </label>
                <input
                  id={daysId}
                  type="range"
                  min={0}
                  max={365}
                  value={days}
                  onChange={(e) => setDays(Number(e.target.value))}
                  className="mt-4 w-full accent-[var(--khata)]"
                />
              </div>
            </div>

            <div className="mt-8 border-t border-ink/10 pt-6">
              <p className="text-[13px] text-ink-soft">Interest owed to you</p>
              <p className="mt-1 font-display text-[44px] leading-none text-khata figures">
                <NumberFlow
                  value={r.interest}
                  locales="en-IN"
                  format={{ style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 }}
                />
              </p>
              <p className="mt-3 text-[13px] leading-[1.6] text-ink-soft figures">
                {r.monthlyRests} monthly {r.monthlyRests === 1 ? "rest" : "rests"} and {r.extraDays}{" "}
                {r.extraDays === 1 ? "day" : "days"} at {r.monthlyRatePct}% a month (RBI bank rate {r.bankRatePct}% × 3).
                Total due now ₹{r.totalDue.toLocaleString("en-IN", { minimumFractionDigits: 2 })}.
              </p>
              <p className="mt-3 text-[12px] text-ink-soft/80">{r.note}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
