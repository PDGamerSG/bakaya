"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Menu } from "lucide-react";
import { cn } from "cn";
import { Logo } from "@/components/brand/logo";

const LINKS = [
  { href: "#try", label: "Try it" },
  { href: "#ladder", label: "How it works" },
  { href: "#features", label: "Features" },
  { href: "#law", label: "The law" },
  { href: "#languages", label: "Languages" },
  { href: "#how", label: "How it is built" },
];

export function SiteNav() {
  const [scrolled, setScrolled] = useState(false);
  const [business, setBusiness] = useState<string | null>(null);
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    // A signed-in owner who comes back to the homepage gets a way back into the ledger.
    fetch("/api/session")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { business?: { name?: string } | null } | null) => setBusiness(d?.business?.name ?? null))
      .catch(() => {});
  }, []);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 border-b transition-[background-color,border-color] duration-200",
        scrolled ? "border-border bg-paper/80 backdrop-blur-xl" : "border-transparent bg-transparent",
      )}
    >
      <nav className="mx-auto grid h-16 max-w-[1240px] grid-cols-[1fr_auto_1fr] items-center px-5 md:px-8" aria-label="Main">
        <Logo />
        <ul className="hidden items-center gap-1 lg:flex">
          {LINKS.map((l) => (
            <li key={l.href}>
              <a href={l.href} className="rounded-full px-3 py-1.5 text-[14px] whitespace-nowrap text-ink-soft transition-colors hover:text-ink">
                {l.label}
              </a>
            </li>
          ))}
        </ul>
        <div className="col-start-3 flex items-center justify-end gap-2">
          {!business && (
            <Link href="/login" className="hidden px-3 py-1.5 text-[14px] text-ink-soft transition-colors hover:text-ink sm:inline">
              Sign in
            </Link>
          )}
          <Link
            href={business ? "/app" : "/login"}
            title={business ? `Open ${business}` : undefined}
            className="inline-flex h-9 items-center rounded-full bg-ink px-4 text-[14px] font-medium whitespace-nowrap text-white transition-[background-color,transform] hover:bg-khata-deep active:scale-[0.97]"
          >
            {business ? "Open your ledger" : "Open the demo"}
          </Link>
          <details ref={menu} className="relative lg:hidden">
            <summary aria-label="Menu" className="flex size-9 cursor-pointer list-none items-center justify-center rounded-full text-ink hover:bg-ink/[0.05] [&::-webkit-details-marker]:hidden">
              <Menu className="size-[18px]" />
            </summary>
            <ul className="absolute right-0 mt-2 w-56 rounded-2xl border border-border bg-surface p-1.5 shadow-[0_24px_48px_-24px_rgb(13_16_23/0.35)]">
              {[...LINKS, { href: "/lab", label: "Guard lab" }, { href: "/simulate", label: "Outcome simulation" }, { href: "https://github.com/PDGamerSG/bakaya", label: "Code on GitHub" }].map((l) => (
                <li key={l.href}>
                  <a href={l.href} onClick={() => menu.current?.removeAttribute("open")} className="block rounded-xl px-3 py-2 text-[14px] text-ink hover:bg-paper">
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </details>
        </div>
      </nav>
    </header>
  );
}
