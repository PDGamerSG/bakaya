"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { cn } from "cn";
import { Logo } from "@/components/brand/logo";

const LINKS = [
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
