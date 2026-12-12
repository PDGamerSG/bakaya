"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowLeft, ChartNoAxesCombined, RefreshCw } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Logo } from "@/components/brand/logo";
import { DEFAULT_SIM, HORIZON_DAYS, SIM_ASSUMPTIONS, simulate, type ArmResult } from "@/lib/simulate";

const MAX_SEED = 2 ** 32 - 1;

const controls = [
  { key: "politeResponse", label: "Pays after a polite reminder", min: 0.1, max: 0.9 },
  { key: "stretcherShare", label: "Buyers who delay", min: 0, max: 0.4 },
  { key: "chronicShare", label: "Chronic non-payers", min: 0, max: 0.25 },
  { key: "manualGapDays", label: "Owner’s follow-up gap", min: 10, max: 60 },
] as const;

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 0 });

function Results({ arm, ladder = false }: { arm: ArmResult; ladder?: boolean }) {
  const rows = [
    ["Invoices paid on time", `${arm.onTimePct}%`],
    ["Value collected within 90 days", `${arm.within90Pct}%`],
    ["Median time to payment", arm.medianDays == null ? "not reached" : `${arm.medianDays} days`],
    ["Amount still unpaid", rupees.format(arm.stuckAmount)],
    ["Interest claim (s.16)", rupees.format(arm.interestClaim)],
    ["Formal cases filed", arm.cases],
  ];

  return (
    <section className="rounded-[20px] border border-border bg-surface p-5 sm:p-6">
      <h2 className="text-[22px] font-medium tracking-[-0.035em]">{arm.label}</h2>
      <p className="mt-3 flex flex-wrap items-baseline gap-x-3 text-[14px] text-ink-soft">
        <span className={`text-[40px] font-medium tracking-[-0.035em] leading-tight figures ${ladder ? "text-stamp" : "text-ink"}`}>
          {arm.collectedPct}%
        </span>
        of invoice value collected
      </p>
      <dl className="mt-4 divide-y divide-rule border-y border-rule text-[14px]">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-3 py-2">
            <dt className="text-ink-soft">{label}</dt>
            <dd className="shrink-0 font-semibold figures">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function CollectionChart({ manual, bakaya }: { manual: ArmResult; bakaya: ArmResult }) {
  const reduceMotion = useReducedMotion();
  const data = manual.curve.map(({ day, pct }, i) => ({ day, manual: pct, bakaya: bakaya.curve[i].pct }));

  return (
    <figure className="mt-10">
      <figcaption className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[24px] font-medium tracking-[-0.035em]">Invoice value collected over time</h2>
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-[14px]">
          <span className="flex items-center gap-2"><span className="w-7 border-t-2 border-dashed border-ink" />{manual.label}</span>
          <span className="flex items-center gap-2 text-stamp"><span className="w-7 border-t-[3px] border-stamp" />{bakaya.label}</span>
        </div>
      </figcaption>
      <div className="h-64 text-[12px] figures sm:h-80">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 10, right: 14, bottom: 0, left: 0 }} title="Percentage of invoice value collected by day after sale">
            <CartesianGrid vertical={false} stroke="var(--rule)" />
            <XAxis dataKey="day" type="number" domain={[0, HORIZON_DAYS]} tickCount={5} stroke="var(--ink-soft)" tickLine={false} />
            <YAxis domain={[0, 100]} unit="%" width={44} stroke="var(--ink-soft)" axisLine={false} tickLine={false} />
            <Tooltip
              labelFormatter={(day) => `Day ${day}`}
              formatter={(value) => `${value}%`}
              contentStyle={{ backgroundColor: "var(--paper)", borderColor: "var(--rule)", borderRadius: 6 }}
              isAnimationActive={false}
            />
            <Line dataKey="manual" name={manual.label} stroke="var(--ink)" strokeDasharray="6 4" strokeWidth={2.5} dot={false} isAnimationActive={!reduceMotion} animationDuration={200} />
            <Line dataKey="bakaya" name={bakaya.label} stroke="var(--stamp)" strokeWidth={3} dot={false} isAnimationActive={!reduceMotion} animationDuration={200} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-center text-[14px] text-ink-soft">Days after sale</p>
    </figure>
  );
}

export function SimulateView() {
  const [settings, setSettings] = useState({ ...DEFAULT_SIM, seed: String(DEFAULT_SIM.seed) });
  const { params, manual, bakaya } = useMemo(() => {
    const seed = Math.min(MAX_SEED, Math.max(0, Math.trunc(Number(settings.seed || DEFAULT_SIM.seed))));
    return simulate({ ...settings, seed });
  }, [settings]);

  return (
    <div className="min-h-svh">
      <header className="mx-auto flex h-16 max-w-[1100px] items-center justify-between px-5 md:px-8">
        <Logo />
        <Link href="/" className="inline-flex items-center gap-1.5 text-[14px] text-ink-soft hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden /> Back
        </Link>
      </header>
      <main className="mx-auto max-w-[1100px] px-5 pb-24 text-ink md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6 pt-6">
          <div>
            <p className="mb-3 flex items-center gap-2 font-semibold text-carbon">
              <ChartNoAxesCombined className="size-5" aria-hidden /> Simulation, not field results
            </p>
            <h1 className="text-[38px] font-medium tracking-[-0.035em] leading-[1.08] md:text-[48px]">How quickly do buyers pay?</h1>
            <p className="mt-3 max-w-[38rem] text-[16px] leading-[1.65] text-ink-soft">
              Compare chasing by hand with the Bakaya ladder on the same {params.invoices} synthetic invoices over {HORIZON_DAYS} days.
              Every number depends on the <a className="underline underline-offset-4" href="#assumptions">assumptions below</a>.
              Adjust the sliders to change them, or use a new seed for a fresh set of invoices.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-[14px] text-ink-soft">
              Seed
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={MAX_SEED}
                value={settings.seed}
                onChange={(e) => setSettings({ ...settings, seed: e.target.value })}
                onBlur={() => setSettings({ ...settings, seed: String(params.seed) })}
                className="h-11 w-32 rounded-xl border border-border bg-surface px-3 text-base text-ink figures"
              />
            </label>
            <button
              type="button"
              onClick={() => setSettings({ ...settings, seed: String((params.seed + 1) >>> 0) })}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-[15px] font-medium text-white hover:bg-khata-deep"
            >
              <RefreshCw className="size-4" aria-hidden /> New run
            </button>
          </div>
        </div>

        <fieldset className="mt-8 grid gap-x-7 gap-y-3 border-y border-ink/15 py-5 sm:grid-cols-2 lg:grid-cols-4">
          <legend className="sr-only">Change the assumptions</legend>
          {controls.map(({ key, label, min, max }) => {
            const days = key === "manualGapDays";
            const value = days ? `${params[key]} days` : `${Math.round(params[key] * 100)}%`;
            return (
              <div key={key}>
                <div className="flex items-baseline justify-between gap-2 text-[14px]">
                  <label htmlFor={key}>{label}</label>
                  <span className="shrink-0 font-semibold text-ink figures">{value}</span>
                </div>
                <input
                  id={key}
                  type="range"
                  min={min}
                  max={max}
                  step={days ? 1 : 0.01}
                  value={params[key]}
                  aria-valuetext={value}
                  onChange={(e) => {
                    let next = e.target.valueAsNumber;
                    // The first 35% of buyers always pay promptly.
                    if (key === "stretcherShare") next = Math.min(next, 0.65 - params.chronicShare);
                    if (key === "chronicShare") next = Math.min(next, 0.65 - params.stretcherShare);
                    setSettings({ ...settings, [key]: next });
                  }}
                  className="mt-1 block h-6 w-full cursor-pointer accent-khata"
                />
              </div>
            );
          })}
        </fieldset>

        <div className="mt-7 grid gap-4 md:grid-cols-2" aria-live="polite">
          <Results arm={manual} />
          <Results arm={bakaya} ladder />
        </div>
        <p className="mt-3 text-[14px] leading-relaxed text-ink-soft">
          The interest claim is what buyers legally owe on late invoices under s.16 of the MSMED Act.
          The case count includes only filings that lead to payment during the run.
        </p>

        <CollectionChart manual={manual} bakaya={bakaya} />

        <section id="assumptions" className="mt-12">
          <h2 className="text-[26px] font-medium tracking-[-0.035em]">What the simulation assumes</h2>
          <ul className="mt-4 grid gap-x-10 sm:grid-cols-2">
            {SIM_ASSUMPTIONS.map((assumption) => (
              <li key={assumption} className="border-t border-border py-3 text-[15px] leading-[1.6]">{assumption}</li>
            ))}
          </ul>
        </section>
        <footer className="mt-6 border-t border-ink/15 pt-5 text-[14px] leading-relaxed text-ink-soft">
          Invoices, buyers and payment probabilities are synthetic. Bakaya uses its production code for the ladder offsets
          (<code>src/lib/ladder.ts</code>) and the s.15 due dates and s.16 interest (<code>src/lib/legal.ts</code>).
        </footer>
      </main>
    </div>
  );
}
