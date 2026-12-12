"use client";

import Link from "next/link";
import { Check, Play } from "lucide-react";
import { cn } from "cn";
import { fmtDate, STAGE_LABEL } from "@/lib/client";
import { daysBetween } from "@/lib/legal";
import { ActionButton, Chip, Section } from "./section";
import type { InvoiceDetail, LadderStep } from "./types";

const STATUS: Record<LadderStep["status"], { label: string; tone: "neutral" | "khata" | "carbon" | "stamp" | "haldi" }> = {
  pending: { label: "Scheduled", tone: "neutral" },
  done: { label: "Done", tone: "stamp" },
  ready: { label: "Waiting for you", tone: "haldi" },
  awaiting_approval: { label: "Waiting for your approval", tone: "haldi" },
  approved: { label: "Approved", tone: "stamp" },
  skipped: { label: "Skipped", tone: "neutral" },
};

export function Ladder({ d, busy, onTick }: { d: InvoiceDetail; busy: boolean; onTick: () => void }) {
  const steps = [...d.ladder].sort((a, b) => a.seq - b.seq);
  const next = steps.find((s) => s.status !== "done" && s.status !== "skipped" && s.status !== "approved");
  const closed = ["paid", "stopped"].includes(d.invoice.status);

  return (
    <Section
      id="ladder"
      title="Reminder ladder"
      note={
        closed
          ? d.invoice.status === "paid"
            ? "Paid. The ladder has stopped."
            : "The buyer replied STOP. Reminders and calls have stopped."
          : "Bakaya runs each step on its date. Steps with legal weight wait for you."
      }
      aside={
        !closed && (
          <ActionButton tone="ghost" busy={busy} onClick={onTick}>
            <Play aria-hidden /> {busy ? "Running…" : "Run due steps"}
          </ActionButton>
        )
      }
    >
      <ol className="relative">
        <span aria-hidden className="absolute top-3 bottom-3 left-[11px] w-px bg-ink/12" />
        {steps.map((s) => {
          const isNext = next?.stage === s.stage && !closed;
          const done = s.status === "done" || s.status === "approved";
          const st = STATUS[s.status] ?? STATUS.pending;
          const inDays = daysBetween(d.today, s.trigger_date);
          return (
            <li key={s.stage} className="relative grid grid-cols-[24px_1fr] gap-4 pb-5 last:pb-0">
              <span
                aria-hidden
                className={cn(
                  "relative z-10 mt-0.5 flex size-[23px] items-center justify-center rounded-full border text-[11px] font-semibold",
                  done
                    ? "border-stamp bg-stamp text-[#f4fbf6]"
                    : isNext
                      ? "border-khata bg-khata text-[#fbf6f2]"
                      : s.status === "skipped"
                        ? "border-ink/15 bg-paper text-ink-soft/50"
                        : "border-ink/25 bg-paper text-ink-soft",
                )}
              >
                {done ? <Check className="size-3.5" /> : s.seq}
              </span>
              <div
                className={cn(
                  "-mt-1 rounded-[4px] px-3 py-2",
                  isNext && "bg-[#fbfcf7] shadow-[0_0_0_1px_rgb(155_28_31/0.25)]",
                )}
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <p className={cn("text-[15px] font-semibold", s.status === "skipped" ? "text-ink-soft/60 line-through" : "text-ink")}>
                    {s.label ?? STAGE_LABEL[s.stage] ?? s.stage}
                  </p>
                  <Chip tone={st.tone}>{st.label}</Chip>
                  {isNext && <span className="text-[12px] font-medium text-khata">Next</span>}
                </div>
                <p className="mt-0.5 text-[13px] text-ink-soft figures">
                  {done && s.done_at
                    ? `Done ${fmtDate(s.done_at)}`
                    : `${fmtDate(s.trigger_date)}${
                        s.status === "pending" ? (inDays > 0 ? ` · in ${inDays} ${inDays === 1 ? "day" : "days"}` : " · due now") : ""
                      }`}
                </p>
                {s.status === "ready" && (
                  <div className="mt-2">
                    {s.stage === "voice_call" && <a href="#call" className="text-[13px] font-medium text-khata underline-offset-4 hover:underline">Start the call</a>}
                    {s.stage === "demand_letter" && <a href="#letter" className="text-[13px] font-medium text-khata underline-offset-4 hover:underline">Draft the letter</a>}
                    {s.stage === "odr_packet" && (
                      <Link href={`/app/invoices/${d.invoice.id}/packet`} className="text-[13px] font-medium text-khata underline-offset-4 hover:underline">
                        Open the filing packet
                      </Link>
                    )}
                  </div>
                )}
                {s.status === "awaiting_approval" && (
                  <a href="#letter" className="mt-2 inline-block text-[13px] font-medium text-khata underline-offset-4 hover:underline">
                    Review and approve the letter
                  </a>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </Section>
  );
}
