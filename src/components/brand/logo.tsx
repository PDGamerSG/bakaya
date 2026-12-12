import Link from "next/link";
import { cn } from "cn";

/** Wordmark: a small indigo tile with "ब" and "bakaya" set in Geist. */
export function Logo({ className, href = "/", tone = "ink" }: { className?: string; href?: string; tone?: "ink" | "paper" }) {
  const onDark = tone === "paper";
  return (
    <Link
      href={href}
      className={cn("inline-flex items-center gap-2 rounded-md", onDark ? "text-white" : "text-ink", className)}
      aria-label="Bakaya home"
    >
      <span
        aria-hidden
        className={cn(
          "inline-flex size-[26px] items-center justify-center rounded-[8px] text-[14px] font-semibold",
          onDark ? "bg-white text-khata-deep" : "bg-khata text-white",
        )}
      >
        ब
      </span>
      <span className="text-[19px] leading-none font-semibold tracking-[-0.035em]">bakaya</span>
    </Link>
  );
}
