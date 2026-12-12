import { cn } from "cn";

const STEPS = ["Describe the sale", "Check it", "Send"];

export function Steps({ current }: { current: 0 | 1 | 2 }) {
  return (
    <ol className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 text-[13px] whitespace-nowrap" aria-label="Progress">
      {STEPS.map((s, i) => (
        <li key={s} className="flex items-center gap-2" aria-current={i === current ? "step" : undefined}>
          <span
            className={cn(
              "flex size-5 items-center justify-center rounded-full border text-[11px] figures transition-colors",
              i < current && "border-stamp bg-stamp text-[#fbf6f2]",
              i === current && "border-khata bg-khata text-[#fbf6f2]",
              i > current && "border-ink/25 text-ink-soft",
            )}
          >
            {i + 1}
          </span>
          <span className={cn(i === current ? "font-medium text-ink" : "text-ink-soft")}>{s}</span>
          {i < STEPS.length - 1 && <span aria-hidden className="mx-0.5 h-px w-4 bg-ink/20" />}
        </li>
      ))}
    </ol>
  );
}
