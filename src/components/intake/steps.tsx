import { cn } from "cn";

const STEPS = ["Describe the sale", "Check it", "Send"];

export function Steps({ current }: { current: 0 | 1 | 2 }) {
  return (
    <ol className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 text-[13px] whitespace-nowrap" aria-label="Progress">
      {STEPS.map((s, i) => (
        <li key={s} className="flex items-center gap-2" aria-current={i === current ? "step" : undefined}>
          <span
            className={cn(
              "flex size-5 items-center justify-center rounded-full border font-mono text-[10px] figures transition-colors",
              i < current && "border-carbon bg-carbon text-white",
              i === current && "border-carbon bg-carbon/10 text-carbon",
              i > current && "border-border bg-surface text-ink-soft",
            )}
          >
            {i + 1}
          </span>
          <span className={cn(i === current ? "font-medium text-ink" : "text-ink-soft")}>{s}</span>
          {i < STEPS.length - 1 && <span aria-hidden className="mx-0.5 h-px w-4 bg-border" />}
        </li>
      ))}
    </ol>
  );
}
