"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { activitySummary, type Activity } from "@/lib/activity";
import { fmtDate } from "@/lib/client";
import { ActivityRow } from "./activity-row";

export type ClockMove = { from: string; today: string; activity: Activity[] };

export function AwaySheet({ move, close }: { move: ClockMove; close: () => void }) {
  const reduced = useReducedMotion();
  return (
    <Dialog open onOpenChange={(open) => { if (!open) close(); }}>
      <DialogContent className="max-h-[88dvh] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden rounded-[20px] bg-surface p-0 motion-reduce:animate-none sm:max-w-xl">
        <DialogHeader className="p-5 pr-10">
          <p className="eyebrow">{fmtDate(move.from)} → {fmtDate(move.today)}</p>
          <DialogTitle className="text-2xl tracking-[-0.04em] text-ink">While you were away</DialogTitle>
          <DialogDescription className="font-medium text-khata">{activitySummary(move.activity)}</DialogDescription>
        </DialogHeader>
        <ol className="divide-y divide-border overflow-y-auto overscroll-contain bg-paper px-5">
          {move.activity.map((entry, i) => (
            <motion.li key={entry.id} initial={reduced ? false : { y: 6, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }} transition={{ duration: reduced ? 0 : 0.22, delay: reduced ? 0 : Math.min(i, 8) * 0.055 }}>
              <ActivityRow entry={entry} onNavigate={close} />
            </motion.li>
          ))}
        </ol>
        <div className="flex justify-end border-t border-border p-4">
          <Link href="/app/activity" onClick={close} className="inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-sm text-white hover:bg-khata-deep">
            View all activity <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      </DialogContent>
    </Dialog>
  );
}
