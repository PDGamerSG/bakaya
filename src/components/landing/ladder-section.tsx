"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { useRef } from "react";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const STEPS = [
  { day: "Day 0", title: "Invoice sent", body: "A GST invoice with a UPI link and QR goes to the buyer on WhatsApp, from your own number.", who: "Bakaya sends" },
  { day: "3 days before", title: "Polite reminder", body: "A short note in the buyer's language with the amount and the link.", who: "Bakaya sends" },
  { day: "Due date", title: "Reminder on the day", body: "The same link, and a line that the payment is due today.", who: "Bakaya sends" },
  { day: "+3 days", title: "Firm reminder", body: "Cites sections 15 and 16 of the MSMED Act and the interest that has built up so far.", who: "Bakaya sends" },
  { day: "+7 days", title: "Voice call", body: "An assistant calls the buyer in their language, says it is automated, and asks for a payment date.", who: "You start it" },
  { day: "+15 days", title: "Demand letter", body: "A letter in your name citing s.15, s.16, s.23 and the buyer's lost tax deduction. Nothing goes out until you approve it.", who: "You approve" },
  { day: "+30 days", title: "ODR filing packet", body: "Statement of claim, interest working, documents list and the full message log, ready for the MSME ODR portal.", who: "You file" },
];

export function LadderSection() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          "[data-fill]",
          { scaleY: 0 },
          {
            scaleY: 1,
            ease: "none",
            scrollTrigger: { trigger: "[data-steps]", start: "top 65%", end: "bottom 65%", scrub: 0.4 },
          },
        );
        gsap.utils.toArray<HTMLElement>("[data-step]").forEach((el) => {
          ScrollTrigger.create({
            trigger: el,
            start: "top 65%",
            end: "bottom 65%",
            toggleClass: { targets: el, className: "is-reached" },
            onLeaveBack: () => el.classList.remove("is-reached"),
            onEnter: () => el.classList.add("is-reached"),
          });
        });
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <section id="ladder" ref={root} className="border-t border-ink/10 py-24 md:py-32">
      <div className="mx-auto grid max-w-[1200px] gap-12 px-5 md:px-8 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <h2 className="font-display text-[36px] leading-[1.08] tracking-[-0.015em] text-ink md:text-[44px]">
            After the invoice, Bakaya does the chasing.
          </h2>
          <p className="mt-5 max-w-[26rem] text-[17px] leading-[1.65] text-ink-soft">
            Code decides when each step runs. The model only writes the words, in the buyer&apos;s language, and never
            the numbers. The ladder stops the moment the buyer pays or replies STOP.
          </p>
        </div>

        <ol data-steps className="relative">
          <span aria-hidden className="absolute top-2 bottom-2 left-[7px] w-px bg-ink/12" />
          <span aria-hidden data-fill className="absolute top-2 bottom-2 left-[7px] w-px origin-top bg-khata" />
          {STEPS.map((s) => (
            <li
              key={s.title}
              data-step
              className="group relative grid gap-1 pb-10 pl-10 last:pb-0 sm:grid-cols-[132px_1fr] sm:gap-6"
            >
              <span
                aria-hidden
                className="absolute top-[7px] left-0 size-[15px] rounded-full border border-ink/25 bg-paper transition-colors duration-300 group-[.is-reached]:border-khata group-[.is-reached]:bg-khata"
              />
              <span className="font-display text-[18px] leading-tight text-ink-soft transition-colors duration-300 group-[.is-reached]:text-khata">
                {s.day}
              </span>
              <div>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h3 className="text-[18px] font-semibold text-ink">{s.title}</h3>
                  <span className="text-[13px] text-ink-soft">{s.who}</span>
                </div>
                <p className="mt-1.5 max-w-[34rem] text-[15px] leading-[1.6] text-ink-soft">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
