"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { CalendarClock, LogOut, Mic, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Logo } from "@/components/brand/logo";
import { api, fmtDate, type Business } from "@/lib/client";

type ShellState = {
  business: Business;
  /** The demo-clock date for this business, YYYY-MM-DD. */
  today: string;
  /** Updates the demo date shown in the top bar after a clock move made elsewhere. */
  setToday: (today: string) => void;
  /** Changes whenever data may have changed (clock moved, reset). Use it as an effect dependency. */
  version: number;
  refresh: () => void;
};

const ShellContext = createContext<ShellState | null>(null);

export function useShell() {
  const ctx = useContext(ShellContext);
  if (!ctx) throw new Error("useShell must be used inside <AppShell>");
  return ctx;
}

/** Today in India, shifted by the business's demo clock offset. */
function shiftedToday(offsetDays: number) {
  const ist = new Date(Date.now() + 5.5 * 3600_000);
  ist.setUTCDate(ist.getUTCDate() + offsetDays);
  return ist.toISOString().slice(0, 10);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [business, setBusiness] = useState<Business | null>(null);
  const [today, setToday] = useState("");
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    api<{ business: Business | null }>("/api/session")
      .then(({ business }) => {
        if (!business) return router.replace("/login");
        setBusiness(business);
        setToday(shiftedToday(Number(business.clock_offset_days) || 0));
      })
      .catch(() => router.replace("/login"));
  }, [router]);

  const value = useMemo(
    () => (business ? { business, today, setToday, version, refresh } : null),
    [business, today, version, refresh],
  );

  if (!value) {
    return (
      <div className="flex min-h-svh items-center justify-center text-[14px] text-ink-soft">Opening the ledger…</div>
    );
  }

  return (
    <ShellContext.Provider value={value}>
      <div className="flex min-h-svh flex-col">
        <TopBar business={value.business} today={today} onClock={(t) => { setToday(t); refresh(); }} />
        <main className="mx-auto w-full max-w-[1240px] flex-1 px-4 pt-8 pb-24 md:px-8">{children}</main>
      </div>
    </ShellContext.Provider>
  );
}

function TopBar({ business, today, onClock }: { business: Business; today: string; onClock: (today: string) => void }) {
  const router = useRouter();
  const path = usePathname();
  const [busy, setBusy] = useState<string | null>(null);

  const move = async (label: string, body: { advance_days?: number; reset?: boolean }) => {
    setBusy(label);
    try {
      const r = await api<{ today: string; ran: Record<string, string[]> }>("/api/clock", { body });
      const steps = Object.values(r.ran ?? {}).flat().length;
      onClock(r.today);
      toast.success(`Demo date is now ${fmtDate(r.today)}`, {
        description: steps ? `${steps} ladder ${steps === 1 ? "step" : "steps"} ran.` : "No ladder steps were due.",
      });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const signOut = async () => {
    await api("/api/session", { method: "DELETE" }).catch(() => {});
    router.replace("/login");
  };

  const nav = [
    { href: "/app", label: "Ledger" },
    { href: "/app/new", label: "New invoice" },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-paper/90 backdrop-blur-md print:hidden">
      <div className="mx-auto flex h-14 max-w-[1240px] items-center gap-4 px-4 md:px-8">
        <Logo href="/app" />
        <nav className="ml-2 hidden items-center gap-1 sm:flex" aria-label="App">
          {nav.map((n) => {
            const active = n.href === "/app" ? path === "/app" : path.startsWith(n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                className={cn(
                  "rounded-md px-3 py-1.5 text-[14px] transition-colors",
                  active ? "bg-ink/[0.07] text-ink" : "text-ink-soft hover:text-ink",
                )}
              >
                {n.label}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <div
            className="hidden items-center gap-1 rounded-md border border-border bg-[#fbfcf7] py-1 pr-1 pl-2.5 md:flex"
            title="Simulated date. Move it forward to see the reminder ladder run."
          >
            <CalendarClock className="size-4 text-haldi" aria-hidden />
            <span className="mr-1 text-[13px] text-ink figures">
              <span className="text-ink-soft">Demo date </span>
              {fmtDate(today)}
            </span>
            {[1, 7].map((d) => (
              <button
                key={d}
                type="button"
                disabled={!!busy}
                onClick={() => move(`+${d}`, { advance_days: d })}
                className="h-7 rounded px-2 text-[13px] font-medium text-ink transition-colors hover:bg-ink/[0.07] disabled:opacity-50"
              >
                {busy === `+${d}` ? "…" : `+${d}d`}
              </button>
            ))}
            <button
              type="button"
              disabled={!!busy}
              onClick={() => move("reset", { reset: true })}
              aria-label="Reset demo date to today"
              className="flex size-7 items-center justify-center rounded text-ink-soft transition-colors hover:bg-ink/[0.07] hover:text-ink disabled:opacity-50"
            >
              <RotateCcw className="size-3.5" />
            </button>
          </div>

          <Link
            href="/app/new"
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-khata px-3 text-[13px] font-medium text-[#fbf6f2] transition-[background-color,transform] hover:bg-khata-deep active:scale-[0.97] sm:hidden"
          >
            <Mic className="size-3.5" /> New
          </Link>

          <div className="hidden text-right leading-tight lg:block">
            <p className="text-[13px] font-medium text-ink">{business.name}</p>
            <p className="text-[12px] text-ink-soft">{business.owner_name}</p>
          </div>
          <button
            type="button"
            onClick={signOut}
            aria-label="Sign out"
            className="flex size-8 items-center justify-center rounded-md text-ink-soft transition-colors hover:bg-ink/[0.07] hover:text-ink"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
