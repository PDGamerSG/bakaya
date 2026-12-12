import Link from "next/link";
import { cn } from "cn";

/** Wordmark: "bakaya" in the display serif with the Odia word beside it. */
export function Logo({ className, href = "/", tone = "ink" }: { className?: string; href?: string; tone?: "ink" | "paper" }) {
  return (
    <Link
      href={href}
      className={cn(
        "group inline-flex items-baseline gap-2 rounded-sm",
        tone === "paper" ? "text-[#fbf6f2]" : "text-ink",
        className,
      )}
      aria-label="Bakaya home"
    >
      <span className={cn(
          "relative inline-flex size-6 translate-y-1 items-center justify-center rounded-[3px] text-[13px] font-display shadow-[inset_0_-2px_0_rgb(0_0_0/0.2)]",
          tone === "paper" ? "bg-[#fbf6f2] text-khata" : "bg-khata text-[#fbf6f2]",
        )}>
        ब
      </span>
      <span className="font-display text-[22px] leading-none tracking-[-0.01em]">bakaya</span>
      <span lang="or" className={cn("text-[13px] leading-none", tone === "paper" ? "text-[#fbf6f2]/60" : "text-ink-soft/70")}>
        ବକାୟା
      </span>
    </Link>
  );
}
