import { cn } from "cn";

/** A page section: white card with a quiet title, optional controls on the right. */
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
    <section id={id} className={cn("scroll-mt-24 rounded-2xl border border-border bg-surface p-5 md:p-6", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[15px] leading-snug font-medium tracking-[-0.01em] text-ink">{title}</h2>
          {note && <p className="mt-1 max-w-[40rem] text-[13px] leading-[1.55] text-ink-soft">{note}</p>}
        </div>
        {aside && <div className="flex flex-wrap items-center gap-2">{aside}</div>}
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

const TONES = {
  ink: "bg-ink text-white hover:bg-khata-deep",
  khata: "bg-ink text-white hover:bg-khata-deep",
  stamp: "bg-stamp text-white hover:bg-stamp/90",
  ghost: "border border-border bg-surface text-ink hover:border-ink/25",
};

/** Class string for the action button look, for links that should look like buttons. */
export function actionClass(tone: keyof typeof TONES = "ink", className?: string) {
  return cn(
    "inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-[13.5px] font-medium whitespace-nowrap transition-[background-color,border-color,transform,opacity] active:scale-[0.97] disabled:pointer-events-none disabled:opacity-55 [&_svg]:size-4 [&_svg]:shrink-0",
    TONES[tone],
    className,
  );
}

/** Small pill action button. */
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
    neutral: "bg-paper-2 text-ink-soft",
    // "khata" was the old red; it now marks something late or broken.
    khata: "bg-danger/10 text-danger",
    carbon: "bg-carbon/10 text-carbon",
    stamp: "bg-stamp/10 text-stamp",
    haldi: "bg-haldi/10 text-haldi",
  };
  return (
    <span className={cn("inline-flex h-5 items-center rounded-full px-2 text-[12px] font-medium whitespace-nowrap", tones[tone], className)}>
      {children}
    </span>
  );
}

export const fieldClass =
  "h-10 w-full min-w-0 rounded-xl border border-border bg-surface px-3 text-[14px] text-ink outline-none transition-colors placeholder:text-ink-soft/60 focus:border-carbon focus-visible:ring-3 focus-visible:ring-carbon/15";
