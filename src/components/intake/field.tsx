import { cn } from "cn";

/** Small label above a form value. */
export function FieldLabel({ htmlFor, children, className }: { htmlFor?: string; children: React.ReactNode; className?: string }) {
  return (
    <label htmlFor={htmlFor} className={cn("block text-[13px] text-ink-soft", className)}>
      {children}
    </label>
  );
}

/** Bordered text input. `flag` marks a field the second model read differently. */
export const handInput = (flag = false) =>
  cn(
    "h-10 w-full min-w-0 rounded-xl border px-3 text-[14px] text-ink figures outline-none transition-colors placeholder:text-ink-soft/50 focus:border-carbon focus-visible:outline-none",
    flag ? "border-haldi bg-haldi/10" : "border-border bg-surface",
  );

/** Native select, kept native for keyboard and mobile behaviour, styled to match. */
export function NativeSelect({ className, flag, ...props }: React.ComponentProps<"select"> & { flag?: boolean }) {
  return (
    <select
      {...props}
      className={cn(
        "h-10 rounded-xl border px-3 text-[14px] text-ink outline-none transition-colors focus:border-carbon focus-visible:outline-none disabled:opacity-50",
        flag ? "border-haldi bg-haldi/10" : "border-border bg-surface",
        className,
      )}
    />
  );
}
