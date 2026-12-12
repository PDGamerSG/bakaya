import { cn } from "cn";

/** Small sans label above a handwritten-looking value, like the printed captions on a bill book. */
export function FieldLabel({ htmlFor, children, className }: { htmlFor?: string; children: React.ReactNode; className?: string }) {
  return (
    <label htmlFor={htmlFor} className={cn("block text-[12px] text-ink-soft", className)}>
      {children}
    </label>
  );
}

/** Text input styled as handwriting on a ruled line. `flag` marks a field the second model read differently. */
export const handInput = (flag = false) =>
  cn(
    "hand w-full min-w-0 border-0 border-b bg-transparent px-0.5 pt-1 pb-0.5 text-[18px] leading-tight text-carbon outline-none transition-colors placeholder:text-ink-soft/40 placeholder:font-sans placeholder:text-[14px] focus:border-carbon focus-visible:outline-none",
    flag ? "border-haldi bg-haldi/10" : "border-ink/20",
  );

/** Native select, kept native for keyboard and mobile behaviour, styled to match. */
export function NativeSelect({ className, flag, ...props }: React.ComponentProps<"select"> & { flag?: boolean }) {
  return (
    <select
      {...props}
      className={cn(
        "h-9 rounded-md border bg-[#fbfcf7] px-2.5 text-[14px] text-ink outline-none transition-colors focus-visible:border-carbon focus-visible:ring-2 focus-visible:ring-carbon/25 disabled:opacity-50",
        flag ? "border-haldi bg-haldi/10" : "border-input",
        className,
      )}
    />
  );
}
