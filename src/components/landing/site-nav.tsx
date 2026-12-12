"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { cn } from "cn";
import { Logo } from "@/components/brand/logo";

const LINKS = [
  { href: "#try", label: "Try it" },
  { href: "#features", label: "Features" },
  { href: "#law", label: "The law" },
  { href: "#languages", label: "Languages" },
  { href: "#how", label: "How it is built" },
  { href: "/api/evals", label: "Evals" },
];

export function SiteNav() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 12);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 transition-[background-color,border-color,backdrop-filter] duration-300",
        scrolled ? "border-b border-border bg-paper/85 backdrop-blur-md" : "border-b border-transparent",
      )}
    >
      <nav className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-5 md:px-8" aria-label="Main">
        <Logo />
        <ul className="hidden items-center gap-0.5 lg:flex">
          {LINKS.map((l) => (
            <li key={l.href}>
              <a
                href={l.href}
                className="rounded-md px-3 py-2 text-[14px] whitespace-nowrap text-ink-soft transition-colors hover:bg-ink/[0.05] hover:text-ink"
              >
                {l.label}
              </a>
            </li>
          ))}
        </ul>
        <details className="relative lg:hidden">
          <summary className="flex h-9 cursor-pointer list-none items-center rounded-md px-3 text-[14px] text-ink-soft hover:bg-ink/[0.05] [&::-webkit-details-marker]:hidden">Menu</summary>
          <ul className="absolute right-0 mt-2 w-52 rounded-[6px] border border-border bg-paper p-1.5 shadow-[0_20px_40px_-24px_rgb(28_35_64/0.5)]">
            {[...LINKS, { href: "/lab", label: "Guard lab" }, { href: "/simulate", label: "Outcome simulation" }, { href: "https://github.com/PDGamerSG/bakaya", label: "Code on GitHub" }].map((l) => (
              <li key={l.href}>
                <a href={l.href} className="block rounded px-3 py-2 text-[14px] text-ink hover:bg-ink/[0.05]">
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </details>
        <Link
          href="/login"
          className="inline-flex h-9 shrink-0 items-center rounded-md bg-ink px-4 text-[14px] font-medium whitespace-nowrap text-paper transition-[background-color,transform] hover:bg-khata active:scale-[0.97]"
        >
          Open the demo
        </Link>
      </nav>
    </header>
  );
}
