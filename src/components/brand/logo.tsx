"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLenis } from "lenis/react";
import { cn } from "cn";
import { Mark } from "@/components/brand/mark";

/**
 * Wordmark: a small indigo tile with "ब" and "bakaya" set in Geist. It always
 * links to the homepage. Clicked on the homepage itself, it scrolls back to the
 * top and clears any #section from the address.
 */
export function Logo({ className, href = "/", tone = "ink", size = "md" }: { className?: string; href?: string; tone?: "ink" | "paper"; size?: "sm" | "md" }) {
  const onDark = tone === "paper";
  const path = usePathname();
  // The homepage scrolls through Lenis, which ignores window.scrollTo; elsewhere this is undefined.
  const lenis = useLenis();
  return (
    <Link
      href={href}
      onClick={(e) => {
        if (path !== href || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        history.replaceState(history.state, "", href);
        const instant = matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (lenis) lenis.scrollTo(0, { immediate: instant });
        else window.scrollTo({ top: 0, behavior: instant ? "auto" : "smooth" });
      }}
      className={cn("inline-flex items-center gap-2 rounded-md", onDark ? "text-white" : "text-ink", className)}
      aria-label="Bakaya home"
    >
      <Mark className={size === "sm" ? "size-[22px]" : "size-[26px]"} tile={onDark ? "#ffffff" : "#2a36b8"} glyph={onDark ? "#161d6b" : "#ffffff"} />
      <span className={cn("leading-none font-semibold tracking-[-0.035em]", size === "sm" ? "text-[17px]" : "text-[19px]")}>bakaya</span>
    </Link>
  );
}
