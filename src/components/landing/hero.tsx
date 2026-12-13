"use client";

import NumberFlow from "@number-flow/react";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, PhoneCall, RotateCcw } from "lucide-react";
import { addDays, statutoryInterest } from "@/lib/legal";
import { Stamp } from "@/components/brand/stamp";

const PRINCIPAL = 233100;
const DUE = "2026-10-28";
const FINAL_DAYS = 45;

/**
 * Landing hero, after Kita and Altur: a plain headline on the page, then one
 * deep brand panel where the product's own cards assemble themselves. The
 * interest counter is the page's single animated moment.
 */
export function Hero() {
  return (
    <section className="pt-28 md:pt-36">
      <div className="mx-auto max-w-[1240px] px-5 md:px-8">
        <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface py-1 pr-3 pl-1.5 text-[13px] text-ink-soft">
          <span className="rounded-full bg-khata px-2 py-0.5 text-[11px] font-medium text-white">New</span>
          Built at HackOdisha 6.0 for suppliers under the MSMED Act
        </span>
        <div className="mt-7 grid grid-cols-[minmax(0,1fr)] items-end gap-8 lg:grid-cols-[1.35fr_0.65fr] lg:gap-14">
          <h1 className="text-[44px] leading-[1.02] tracking-[-0.045em] text-ink sm:text-[60px] lg:text-[72px]">
            The law gives your buyer 45 days. Bakaya makes them keep to it.
          </h1>
          <div className="lg:pb-2">
            <p className="text-[17px] leading-[1.6] text-ink-soft">
              Say the sale out loud in Odia, Hindi, Bengali or English. Bakaya writes the GST invoice, reminds and calls
              the buyer in their language, and builds the MSMED Act case if they still do not pay.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-2.5">
              <Link
                href="/login"
                className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-[15px] font-medium text-white transition-[background-color,transform] hover:bg-khata-deep active:scale-[0.97]"
              >
                Open the demo ledger <ArrowRight className="size-4" aria-hidden />
              </Link>
              <a href="#try" className="inline-flex h-11 items-center rounded-full border border-border bg-surface px-5 text-[15px] text-ink transition-colors hover:border-ink/30">
                Try a sale sentence
              </a>
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto mt-14 max-w-[1240px] px-3 md:px-5">
        <ProductPanel />
      </div>

      <div className="mx-auto max-w-[1240px] px-5 md:px-8">
        <dl className="grid grid-cols-1 border-b border-border sm:grid-cols-3">
          {[
            { k: "₹8.1 lakh crore", v: "owed to India's micro, small and medium businesses, stuck in late payments", src: "Economic Survey 2025-26, as reported", href: "https://www.businesstoday.in/industry/story/rs-81-lakh-crore-stuck-in-dues-msme-growth-hinges-on-dispute-reform-warns-white-paper-518307-2026-02-27" },
            { k: "1.7%", v: "of applications to Odisha's facilitation council were disposed of on the Samadhaan portal", src: "MSME Samadhaan, state-wise data", href: "https://samadhaan.msme.gov.in/MyMsme/MSEFC/MSEFC_Welcome.aspx" },
            { k: "45 days", v: "the longest a buyer may take to pay a micro or small supplier", src: "MSMED Act 2006, s.15", href: "https://dcmsme.gov.in/MSMED2006.pdf" },
          ].map((s, i) => (
            <div key={s.k} className={`py-8 sm:px-8 ${i > 0 ? "border-t border-border sm:border-t-0 sm:border-l" : "sm:pl-0"}`}>
              <dt className="text-[30px] leading-none font-medium tracking-[-0.04em] text-ink figures">{s.k}</dt>
              <dd className="mt-2 max-w-[18rem] text-[14px] leading-[1.55] text-ink-soft">{s.v}</dd>
              <dd className="mt-1.5 text-[12px] text-ink-soft/80">
                Source: <a href={s.href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-ink">{s.src}</a>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function ProductPanel() {
  const reduce = useReducedMotion();
  const [run, setRun] = useState(0);
  const [counted, setDays] = useState(0);
  const days = reduce ? FINAL_DAYS : counted;
  const raf = useRef<number | null>(null);

  useEffect(() => {
    if (reduce) return;
    let start: number | null = null;
    const delay = 1400;
    const dur = 2600;
    const tick = (t: number) => {
      start ??= t;
      const p = Math.min(1, Math.max(0, (t - start - delay) / dur));
      setDays(Math.round(FINAL_DAYS * p * p));
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [run, reduce]);

  const interest = useMemo(() => (days > 0 ? statutoryInterest(PRINCIPAL, DUE, addDays(DUE, days)).interest : 0), [days]);
  const done = days >= FINAL_DAYS;

  const enter = (i: number) =>
    reduce
      ? {}
      : {
          initial: { opacity: 0, y: 18 },
          animate: { opacity: 1, y: 0 },
          transition: { delay: 0.15 + i * 0.18, duration: 0.6, ease: [0.22, 1, 0.36, 1] as const },
        };

  return (
    <div className="panel relative overflow-hidden rounded-[22px] p-4 sm:p-6 md:p-10">
      <div key={run} className="relative grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-12 md:gap-5">
        {/* Voice note */}
        <motion.div {...enter(0)} className="float-card p-4 md:col-span-5 md:mt-10 md:self-start">
          <p className="eyebrow flex items-center justify-between">
            <span>Voice note · Odia</span>
            <span>0:09</span>
          </p>
          <div className="mt-3 flex items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-khata text-white">
              <Waveform />
            </span>
            <div className="min-w-0">
              <p lang="or" className="truncate text-[15px] text-ink">ଶ୍ରୀରାମ ଟେକ୍ସଟାଇଲ୍ସ, ୧୨୦ଟି ସମ୍ବଲପୁରୀ ଶାଢ଼ୀ</p>
              <p className="truncate text-[12px] text-ink-soft">Shree Ram Textiles, 120 Sambalpuri sarees, ₹1,850 each</p>
            </div>
          </div>
        </motion.div>

        {/* Invoice */}
        <motion.div {...enter(1)} className="float-card p-5 md:col-span-7 md:row-span-2">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="eyebrow">GST invoice</p>
              <p className="mt-1.5 text-[18px] font-medium tracking-[-0.02em] text-ink">Shree Ram Textiles, Surat</p>
            </div>
            <span className="rounded-full bg-paper px-2.5 py-1 font-mono text-[11px] text-ink-soft">UHW/26-27/041</span>
          </div>
          <table className="mt-4 w-full text-[13px]">
            <thead>
              <tr className="border-y border-border text-left text-ink-soft">
                <th className="py-2 font-normal">Item</th>
                <th className="py-2 text-right font-normal">Qty</th>
                <th className="py-2 text-right font-normal">Rate</th>
                <th className="py-2 text-right font-normal">Amount</th>
              </tr>
            </thead>
            <tbody className="figures text-ink">
              <tr className="border-b border-border">
                <td className="py-2.5">Sambalpuri ikat saree</td>
                <td className="py-2.5 text-right">120</td>
                <td className="py-2.5 text-right">₹1,850</td>
                <td className="py-2.5 text-right">₹2,22,000</td>
              </tr>
              <tr className="border-b border-border text-ink-soft">
                <td className="py-2.5">GST 5%</td>
                <td />
                <td />
                <td className="py-2.5 text-right">₹11,100</td>
              </tr>
            </tbody>
          </table>
          <div className="mt-4 grid grid-cols-2 gap-3 text-[13px]">
            <div className="rounded-xl bg-paper px-3.5 py-3">
              <p className="text-ink-soft">Total</p>
              <p className="mt-0.5 text-[20px] font-medium tracking-[-0.03em] text-ink figures">₹2,33,100</p>
            </div>
            <div className="rounded-xl bg-paper px-3.5 py-3">
              <p className="text-ink-soft">Due under s.15</p>
              <p className="mt-0.5 text-[20px] font-medium tracking-[-0.03em] text-ink figures">28 Oct 2026</p>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-border p-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[13px] text-ink-soft">Interest the buyer owes under s.16</p>
              {done ? <Stamp tone="overdue" slam>Overdue</Stamp> : <span className="text-[12px] text-ink-soft/70">counting</span>}
            </div>
            <p className="mt-1 text-[34px] leading-none font-medium tracking-[-0.04em] text-ink figures">
              <NumberFlow value={interest} locales="en-IN" format={{ style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 }} />
            </p>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-paper-2" aria-hidden>
              <div className="h-full rounded-full bg-danger transition-[width] duration-100" style={{ width: `${(days / FINAL_DAYS) * 100}%` }} />
            </div>
            <div className="mt-2 flex items-center justify-between text-[12px] text-ink-soft figures">
              <span>
                {days} {days === 1 ? "day" : "days"} past due · 18.75% a year, compounded monthly
              </span>
              <button type="button" onClick={() => {
                  setDays(0);
                  setRun((r) => r + 1);
                }} className="inline-flex items-center gap-1 rounded px-1 py-0.5 transition-colors hover:text-ink">
                <RotateCcw className="size-3" aria-hidden /> Replay
              </button>
            </div>
          </div>
        </motion.div>

        {/* Call */}
        <motion.div {...enter(2)} className="float-card p-4 md:col-span-5 md:self-end">
          <div className="flex items-center justify-between">
            <p className="eyebrow">AI call · Hindi</p>
            <span className="inline-flex items-center gap-1.5 text-[12px] text-stamp">
              <span className="size-1.5 rounded-full bg-stamp motion-safe:animate-pulse" /> 01:19
            </span>
          </div>
          <div className="mt-3 space-y-2 text-[13px]">
            <p className="max-w-[90%] rounded-2xl rounded-tl-md bg-paper px-3 py-2 text-ink">
              <span className="mb-0.5 flex items-center gap-1.5 text-[11px] text-ink-soft">
                <PhoneCall className="size-3" aria-hidden /> Bakaya, automated
              </span>
              ₹2,33,100 was due on 28 October. When can you pay?
            </p>
            <p className="ml-auto max-w-[80%] rounded-2xl rounded-tr-md bg-khata px-3 py-2 text-white">Friday, 7 November. Send the link.</p>
          </div>
          <div className="mt-3 flex items-center gap-2 text-[12px] text-ink-soft">
            <Stamp tone="promised">Promised 7 Nov</Stamp>
            <span>Pay link sent on WhatsApp</span>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

function Waveform() {
  return (
    <span className="flex h-4 items-center gap-[2px]" aria-hidden>
      {[0.5, 0.9, 0.6, 1, 0.7].map((h, i) => (
        <span
          key={i}
          className="w-[2px] rounded-full bg-white motion-safe:animate-[wave_0.9s_ease-in-out_infinite]"
          style={{ height: `${h * 100}%`, animationDelay: `${i * 0.12}s` }}
        />
      ))}
    </span>
  );
}
