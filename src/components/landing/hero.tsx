"use client";

import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import NumberFlow from "@number-flow/react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { addDays, statutoryInterest } from "@/lib/legal";

gsap.registerPlugin(useGSAP);

const PRINCIPAL = 233100;
const DUE = "2026-10-28";
const FINAL_DAYS = 45;

/** The landing hero: copy on the left, a bill-book slip that writes itself on the right. */
export function Hero() {
  return (
    <section className="relative overflow-hidden pt-28 pb-20 md:pt-36 md:pb-28">
      <div className="mx-auto grid max-w-[1200px] grid-cols-[minmax(0,1fr)] items-start gap-14 px-5 md:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-14">
        <div className="max-w-[38rem] pt-2 lg:pt-8">
          <h1 className="font-display text-[42px] leading-[1.04] tracking-[-0.02em] text-ink sm:text-[52px] lg:text-[60px]">
            The law gives your buyer 45 days. Bakaya makes them keep to it.
          </h1>
          <p className="mt-7 max-w-[30rem] text-[18px] leading-[1.6] text-ink-soft">
            Say the sale out loud in Odia, Hindi, Bengali or English. Bakaya writes the GST invoice, reminds the buyer
            in their own language, and gets the MSMED Act case ready if they still do not pay.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Link
              href="/login"
              className="inline-flex h-12 items-center rounded-md bg-khata px-6 text-[15px] font-medium text-[#fbf6f2] shadow-[inset_0_-2px_0_rgb(0_0_0/0.18)] transition-[background-color,transform] hover:bg-khata-deep active:scale-[0.97]"
            >
              Open the demo ledger
            </Link>
            <a
              href="#ladder"
              className="inline-flex h-12 items-center rounded-md border border-ink/15 px-5 text-[15px] text-ink transition-colors hover:border-ink/40"
            >
              See what happens after the invoice
            </a>
          </div>
          <p className="mt-12 max-w-[28rem] border-t border-ink/10 pt-5 text-[14px] leading-[1.6] text-ink-soft">
            About <span className="font-medium text-ink">₹8.1 lakh crore</span> owed to India&apos;s micro and small
            businesses is stuck in late payments. In Odisha, the official council settled about 1.7% of the cases filed.
          </p>
        </div>

        <BillSlip />
      </div>
    </section>
  );
}

function BillSlip() {
  const root = useRef<HTMLDivElement>(null);
  const tl = useRef<gsap.core.Timeline | null>(null);
  const [days, setDays] = useState(0);
  const [done, setDone] = useState(false);

  const interest = useMemo(
    () => (days > 0 ? statutoryInterest(PRINCIPAL, DUE, addDays(DUE, days)).interest : 0),
    [days],
  );

  useGSAP(
    () => {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduce) {
        setDays(FINAL_DAYS);
        setDone(true);
        return;
      }
      const counter = { d: 0 };
      const t = gsap.timeline({ delay: 0.35 });
      t.from("[data-slip]", { y: 24, rotate: 1.5, opacity: 0, duration: 0.8, ease: "power3.out" })
        .from("[data-voice]", { y: 10, opacity: 0, duration: 0.45, ease: "power2.out" }, "-=0.3")
        .fromTo(
          "[data-transcript]",
          { clipPath: "inset(0 100% 0 0)" },
          { clipPath: "inset(0 0% 0 0)", duration: 1.7, ease: "none" },
        )
        .to("[data-voice]", { opacity: 0.55, duration: 0.3 })
        .fromTo(
          "[data-write]",
          { clipPath: "inset(-20% 100% -20% 0)" },
          { clipPath: "inset(-20% 0% -20% 0)", duration: 0.55, ease: "power1.inOut", stagger: 0.32 },
          "-=0.1",
        )
        .from("[data-meter]", { opacity: 0, y: 8, duration: 0.4, ease: "power2.out" }, "+=0.2")
        .to(counter, {
          d: FINAL_DAYS,
          duration: 2.6,
          ease: "power1.in",
          onUpdate: () => setDays(Math.round(counter.d)),
        })
        .add(() => setDone(true));
      tl.current = t;
    },
    { scope: root },
  );

  const replay = () => {
    setDone(false);
    setDays(0);
    tl.current?.restart();
  };

  return (
    <div ref={root} className="relative lg:pt-2">
      <div
        data-voice
        className="relative z-10 mx-auto mb-[-14px] flex w-[92%] items-center gap-3 rounded-full bg-ink py-2.5 pr-5 pl-2.5 text-paper shadow-[0_14px_30px_-18px_rgb(28_35_64/0.7)]"
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-khata">
          <Waveform />
        </span>
        <span className="min-w-0 flex-1">
          <span data-transcript lang="or" className="block truncate text-[14px] leading-tight">
            ଶ୍ରୀରାମ ଟେକ୍ସଟାଇଲ୍ସ, ୧୨୦ଟି ସମ୍ବଲପୁରୀ ଶାଢ଼ୀ, ପ୍ରତି ଶାଢ଼ୀ ୧୮୫୦ ଟଙ୍କା
          </span>
          <span className="block text-[11px] text-paper/55">Voice note from Sabita, in Odia · 9 s</span>
        </span>
      </div>

      <div
        data-slip
        className="relative rounded-[4px] bg-[#fbfcf7] px-6 pt-10 pb-6 shadow-[0_1px_0_rgb(28_35_64/0.06),0_30px_60px_-30px_rgb(28_35_64/0.35)] sm:px-8"
      >
        {/* perforation along the top, like a tear-off bill book */}
        <div
          aria-hidden
          className="absolute inset-x-3 top-3 h-1.5"
          style={{ backgroundImage: "radial-gradient(circle, var(--paper) 2px, transparent 2.5px)", backgroundSize: "10px 6px" }}
        />
        <div className="flex items-start justify-between gap-4 border-b border-ink/15 pb-3">
          <div>
            <p className="text-[13px] font-semibold text-ink">Utkal Handloom Weavers</p>
            <p className="text-[12px] text-ink-soft">Weavers Colony, Nuapatna · GSTIN 21ABCDE1234F1ZC</p>
          </div>
          <p className="font-mono text-[11px] whitespace-nowrap text-ink-soft">UHW/26-27/041</p>
        </div>

        <dl className="ruled mt-1 text-[15px]">
          <SlipRow label="Bill to">Shree Ram Textiles, Surat</SlipRow>
          <SlipRow label="Item">Sambalpuri ikat sarees × 120</SlipRow>
          <SlipRow label="Rate">₹1,850 each · GST 5%</SlipRow>
          <SlipRow label="Total">₹2,33,100</SlipRow>
          <SlipRow label="Due (s.15)">28 Oct 2026</SlipRow>
        </dl>

        <div data-meter className="mt-5 grid grid-cols-[1fr_auto] items-end gap-4 rounded-[3px] bg-paper-2/70 px-4 py-4">
          <div>
            <p className="text-[12px] text-ink-soft">Interest the buyer owes under s.16</p>
            <p className="mt-1 font-display text-[34px] leading-none text-khata figures">
              <NumberFlow
                value={interest}
                locales="en-IN"
                format={{ style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 }}
              />
            </p>
            <p className="mt-2 text-[12px] text-ink-soft figures">
              {days} {days === 1 ? "day" : "days"} past due · 18.75% a year, compounded monthly
            </p>
          </div>
          <div className="flex h-[54px] items-center">
            {done ? (
              <StampSlam />
            ) : (
              <span className="text-[12px] text-ink-soft/60">counting</span>
            )}
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between text-[12px] text-ink-soft">
          <span>Reminder 3 of 6 sent in Hindi, the buyer&apos;s language</span>
          <button
            type="button"
            onClick={replay}
            className="inline-flex items-center gap-1.5 rounded px-1.5 py-1 text-ink-soft transition-colors hover:text-ink"
          >
            <RotateCcw className="size-3.5" aria-hidden /> Replay
          </button>
        </div>
      </div>
    </div>
  );
}

function SlipRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid h-8 grid-cols-[96px_1fr] items-end">
      <dt className="pb-1 text-[12px] text-ink-soft">{label}</dt>
      <dd data-write className="hand truncate pb-0.5 text-[19px] leading-none text-carbon">
        {children}
      </dd>
    </div>
  );
}

function StampSlam() {
  const ref = useRef<HTMLSpanElement>(null);
  useGSAP(() => {
    gsap.fromTo(
      ref.current,
      { scale: 1.9, opacity: 0, rotate: -14 },
      { scale: 1, opacity: 1, rotate: -6, duration: 0.32, ease: "back.out(2.4)" },
    );
  });
  return (
    <span ref={ref} className="stamp px-2.5 py-1 text-[13px] text-khata">
      Overdue
    </span>
  );
}

function Waveform() {
  return (
    <span className="flex h-4 items-center gap-[2px]" aria-hidden>
      {[0.5, 0.9, 0.6, 1, 0.7].map((h, i) => (
        <span
          key={i}
          className="w-[2px] rounded-full bg-[#fbf6f2] motion-safe:animate-[wave_0.9s_ease-in-out_infinite]"
          style={{ height: `${h * 100}%`, animationDelay: `${i * 0.12}s` }}
        />
      ))}
    </span>
  );
}
