"use client";

import { motion, useReducedMotion } from "motion/react";
import { cn } from "cn";

const TONE = {
  paid: "text-stamp",
  overdue: "text-danger",
  promised: "text-carbon",
  waiting: "text-haldi",
  neutral: "text-ink-soft",
} as const;

/** A status pill with a coloured dot. With `slam`, it pops in when it mounts. */
export function Stamp({
  children,
  tone = "neutral",
  slam = false,
  className,
}: {
  children: React.ReactNode;
  tone?: keyof typeof TONE;
  slam?: boolean;
  className?: string;
}) {
  const reduce = useReducedMotion();
  if (!slam || reduce) return <span className={cn("stamp text-[12px]", TONE[tone], className)}>{children}</span>;
  return (
    <motion.span
      initial={{ scale: 0.6, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 520, damping: 26, mass: 0.6 }}
      className={cn("stamp text-[12px]", TONE[tone], className)}
    >
      {children}
    </motion.span>
  );
}

export function StatusStamp({ status, daysOverdue, onPlan }: { status: string; daysOverdue?: number; onPlan?: boolean }) {
  if (status === "paid") return <Stamp tone="paid">Paid</Stamp>;
  if (status === "promised") return <Stamp tone="promised">{onPlan ? "On plan" : "Promised"}</Stamp>;
  if (status === "disputed") return <Stamp tone="waiting">Disputed</Stamp>;
  if (status === "stopped") return <Stamp tone="neutral">Stopped</Stamp>;
  if ((daysOverdue ?? 0) > 0) return <Stamp tone="overdue">{daysOverdue}d overdue</Stamp>;
  return <Stamp tone="neutral">Open</Stamp>;
}
