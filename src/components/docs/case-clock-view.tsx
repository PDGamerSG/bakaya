"use client";

import { useEffect, useState } from "react";
import { Loader2, Timer } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { api, fmtDate } from "@/lib/client";

type Milestone = { id: string; label: string; section: string; due: string | null; done_on: string | null; status: "done" | "overdue" | "due_soon" | "upcoming" | "waiting"; days_left: number | null };
type Clock = { stage: string; milestones: Milestone[]; next: Milestone | null; caveat: string; sources: string[] };
type Events = Record<string, string | number | null | undefined>;

const EVENTS: { key: string; label: string }[] = [
  { key: "mediation_ended_on", label: "Mediation ended without settlement" },
  { key: "settled_on", label: "Settled in mediation" },
  { key: "arbitration_referred_on", label: "Referred to arbitration" },
  { key: "pleadings_completed_on", label: "Pleadings completed" },
  { key: "award_on", label: "Award passed" },
  { key: "challenged_on", label: "Buyer challenged the award" },
];

const TONE: Record<Milestone["status"], string> = {
  done: "bg-stamp/10 text-stamp",
  overdue: "bg-danger/10 text-danger",
  due_soon: "bg-haldi/10 text-haldi",
  upcoming: "bg-carbon/10 text-carbon",
  waiting: "bg-paper-2 text-ink-soft",
};

/** Track the filed case against the 2026 amendment's time limits (as reported). */
export function CaseClockView({ buyerId, today }: { buyerId: string; today: string }) {
  const [clock, setClock] = useState<Clock | null>(null);
  const [events, setEvents] = useState<Events>({});
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [filed, setFiled] = useState(today);
  const [event, setEvent] = useState(EVENTS[0].key);
  const [eventDate, setEventDate] = useState(today);

  useEffect(() => {
    api<{ case: { events: Events } | null; clock: Clock | null }>(`/api/buyers/${buyerId}/odr-case`)
      .then((r) => {
        setClock(r.clock);
        setEvents(r.case?.events ?? {});
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
  }, [buyerId]);

  const post = async (body: Events) => {
    setBusy(true);
    try {
      const r = await api<{ case: { events: Events }; clock: Clock }>(`/api/buyers/${buyerId}/odr-case`, { body });
      setClock(r.clock);
      setEvents(r.case.events);
      toast.success("Case updated");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!loaded) return null;
  return (
    <section className="mt-10 rounded-2xl border border-border bg-surface p-5 md:p-6 print:hidden" aria-labelledby="clock-h">
      <h2 id="clock-h" className="flex items-center gap-2 text-[15px] font-medium text-ink">
        <Timer className="size-4 text-carbon" aria-hidden /> Case clock
      </h2>
      {!clock ? (
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <p className="w-full text-[13px] text-ink-soft">Filed on the ODR portal? Enter the date and Bakaya counts down each stage.</p>
          <input type="date" value={filed} onChange={(e) => setFiled(e.target.value)} className="h-10 max-w-full rounded-xl border border-border bg-surface px-3 text-[14px] text-ink outline-none focus:border-carbon" aria-label="Filing date" />
          <button type="button" disabled={busy} onClick={() => post({ filed_on: filed })} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-ink px-4 text-[13px] font-medium text-white transition-colors hover:bg-khata-deep disabled:opacity-60">
            {busy && <Loader2 className="size-3.5 animate-spin" />} Start the clock
          </button>
        </div>
      ) : (
        <>
          <p className="mt-1 text-[13px] text-ink-soft">
            Filed {fmtDate(String(events.filed_on))}. Stage: {clock.stage.replaceAll("_", " ")}.
            {clock.next?.days_left != null && ` Next: ${clock.next.label.toLowerCase()}, ${clock.next.days_left < 0 ? `${-clock.next.days_left} days overdue` : `${clock.next.days_left} days left`}.`}
          </p>
          <ol className="mt-4 space-y-2">
            {clock.milestones.map((m) => (
              <li key={m.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border pb-2">
                <span className="min-w-0">
                  <span className="text-[14px] text-ink">{m.label}</span>
                  <span className="block text-[12px] text-ink-soft">{m.section}</span>
                </span>
                <span className="flex items-center gap-2 text-[13px]">
                  {m.done_on ? `Done ${fmtDate(m.done_on)}` : m.due ? `By ${fmtDate(m.due)}` : "Starts after the previous step"}
                  <span className={cn("rounded-full px-2 py-0.5 text-[12px] font-medium figures", TONE[m.status])}>
                    {m.status === "overdue" ? `${-(m.days_left ?? 0)}d overdue` : m.status === "due_soon" || m.status === "upcoming" ? `${m.days_left}d left` : m.status}
                  </span>
                </span>
              </li>
            ))}
          </ol>
          <div className="mt-4 flex flex-wrap items-end gap-2">
            <select value={event} onChange={(e) => setEvent(e.target.value)} className="h-10 max-w-full rounded-xl border border-border bg-surface px-3 text-[14px] text-ink outline-none focus:border-carbon" aria-label="What happened">
              {EVENTS.map((e) => (
                <option key={e.key} value={e.key}>
                  {e.label}
                </option>
              ))}
            </select>
            <input type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} className="h-10 max-w-full rounded-xl border border-border bg-surface px-3 text-[14px] text-ink outline-none focus:border-carbon" aria-label="Date" />
            <button type="button" disabled={busy} onClick={() => post({ [event]: eventDate })} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-surface px-4 text-[13px] text-ink transition-colors hover:border-ink/25 disabled:opacity-60">
              {busy && <Loader2 className="size-3.5 animate-spin" />} Record
            </button>
          </div>
          <p className="mt-4 text-[12px] leading-[1.6] text-ink-soft">
            {clock.caveat} Sources:{" "}
            {clock.sources.map((s, i) => (
              <a key={s} href={s} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                [{i + 1}]
              </a>
            ))}
          </p>
        </>
      )}
    </section>
  );
}
