import { cn } from "cn";

/** A ledger section: serif heading on a hairline rule, optional controls on the right. */
export function Section({
  id,
  title,
  note,
  aside,
  children,
  className,
}: {
  id?: string;
  title: string;
  note?: React.ReactNode;
  aside?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section id={id} className={cn("scroll-mt-24 border-t border-ink/12 pt-6", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-[24px] leading-tight text-ink">{title}</h2>
          {note && <p className="mt-1 max-w-[40rem] text-[14px] leading-[1.55] text-ink-soft">{note}</p>}
        </div>
        {aside && <div className="flex flex-wrap items-center gap-2">{aside}</div>}
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

const TONES = {
  ink: "bg-ink text-paper hover:bg-ink/85",
  khata: "bg-khata text-[#fbf6f2] hover:bg-khata-deep shadow-[inset_0_-2px_0_rgb(0_0_0/0.18)]",
  stamp: "bg-stamp text-[#f4fbf6] hover:bg-stamp/90",
  ghost: "border border-ink/15 text-ink hover:border-ink/40 bg-transparent",
};

/** Class string for the action button look, for links that should look like buttons. */
export function actionClass(tone: keyof typeof TONES = "ink", className?: string) {
  return cn(
    "inline-flex h-9 items-center justify-center gap-1.5 rounded-md px-3.5 text-[14px] font-medium whitespace-nowrap transition-[background-color,border-color,transform,opacity] active:scale-[0.97] disabled:pointer-events-none disabled:opacity-55 [&_svg]:size-4 [&_svg]:shrink-0",
    TONES[tone],
    className,
  );
}

/** Small action button in the ledger style. */
export function ActionButton({
  children,
  onClick,
  busy,
  disabled,
  tone = "ink",
  type = "button",
  className,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  busy?: boolean;
  disabled?: boolean;
  tone?: "ink" | "khata" | "ghost" | "stamp";
  type?: "button" | "submit";
  className?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={actionClass(tone, className)}
    >
      {children}
    </button>
  );
}

export function Chip({ children, tone = "neutral", className }: { children: React.ReactNode; tone?: "neutral" | "khata" | "carbon" | "stamp" | "haldi"; className?: string }) {
  const tones = {
    neutral: "bg-ink/[0.06] text-ink-soft",
    khata: "bg-khata/10 text-khata",
    carbon: "bg-carbon/10 text-carbon",
    stamp: "bg-stamp/10 text-stamp",
    haldi: "bg-haldi/15 text-[#8a5e08]",
  };
  return (
    <span className={cn("inline-flex h-5 items-center rounded-[3px] px-1.5 text-[12px] font-medium whitespace-nowrap", tones[tone], className)}>
      {children}
    </span>
  );
}

export const fieldClass =
  "h-9 w-full rounded-md border border-input bg-[#fbfcf7] px-2.5 text-[14px] text-ink outline-none transition-colors placeholder:text-ink-soft/60 focus-visible:border-carbon focus-visible:ring-2 focus-visible:ring-carbon/20";
