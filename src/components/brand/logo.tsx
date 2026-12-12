import Link from "next/link";
import { cn } from "cn";
import { Mark } from "@/components/brand/mark";

/** Wordmark: a small indigo tile with "ब" and "bakaya" set in Geist. */
export function Logo({ className, href = "/", tone = "ink" }: { className?: string; href?: string; tone?: "ink" | "paper" }) {
  const onDark = tone === "paper";
  return (
    <Link
      href={href}
      className={cn("inline-flex items-center gap-2 rounded-md", onDark ? "text-white" : "text-ink", className)}
      aria-label="Bakaya home"
    >
      <Mark className="size-[26px]" tile={onDark ? "#ffffff" : "#2a36b8"} glyph={onDark ? "#161d6b" : "#ffffff"} />
      <span className="text-[19px] leading-none font-semibold tracking-[-0.035em]">bakaya</span>
    </Link>
  );
}
