"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { OWNER_LANGS, ownerText, type OwnerKey, type OwnerLang } from "@/lib/owner-i18n";
import { Activity, BarChart3, BookOpen, CalendarClock, FlaskConical, Inbox, LogOut, Mic, Plus, RotateCcw, Users } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { AwaySheet, type ClockMove } from "./away-sheet";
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
  /** Owner interface language (English, Hindi or Odia) and a translator for the main labels. */
  lang: OwnerLang;
  setLang: (lang: OwnerLang) => void;
  t: (key: OwnerKey) => string;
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
  const [lang, setLangState] = useState<OwnerLang>(() => {
    if (typeof window === "undefined") return "en";
    const saved = window.localStorage.getItem("bakaya-owner-lang");
    return saved === "hi" || saved === "or" ? saved : "en";
  });
  const setLang = useCallback((l: OwnerLang) => {
    setLangState(l);
    window.localStorage.setItem("bakaya-owner-lang", l);
  }, []);
  const t = useCallback((key: OwnerKey) => ownerText(lang, key), [lang]);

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
    () => (business ? { business, today, setToday, version, refresh, lang, setLang, t } : null),
    [business, today, version, refresh, lang, setLang, t],
  );

  if (!value) {
    return (
      <div className="flex min-h-svh items-center justify-center gap-2 text-[14px] text-ink-soft"><span className="size-2 animate-pulse rounded-full bg-carbon" /> Opening the ledger…</div>
    );
  }

  return (
    <ShellContext.Provider value={value}>
      <div className="min-h-svh lg:grid lg:grid-cols-[248px_minmax(0,1fr)] print:block">
        <SideBar business={value.business} today={today} onClock={(t) => { setToday(t); refresh(); }} />
        <main className="mx-auto w-full max-w-[1180px] px-4 pt-6 pb-24 md:px-8 lg:pt-10 print:max-w-none print:p-0">{children}</main>
      </div>
    </ShellContext.Provider>
  );
}

const NAV: { href: string; key: OwnerKey; icon: typeof BookOpen }[] = [
  { href: "/app", key: "ledger", icon: BookOpen },
  { href: "/app/new", key: "newInvoice", icon: Plus },
  { href: "/app/buyers", key: "buyers", icon: Users },
  { href: "/app/activity", key: "activity", icon: Activity },
  { href: "/app/inbox", key: "inbox", icon: Inbox },
  { href: "/app/reports", key: "reports", icon: BarChart3 },
  { href: "/lab", key: "guardLab", icon: FlaskConical },
];

function SideBar({ business, today, onClock }: { business: Business; today: string; onClock: (today: string) => void }) {
  const { t, lang, setLang } = useShell();
  const router = useRouter();
  const path = usePathname();
  const [away, setAway] = useState<ClockMove | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const move = async (label: string, body: { advance_days?: number; reset?: boolean }) => {
    setBusy(label);
    try {
      const r = await api<Omit<ClockMove, "from">>("/api/clock", { body });
      setAway({ from: today, today: r.today, activity: r.activity });
      onClock(r.today);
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

  const isActive = (href: string) => (href === "/app" ? path === "/app" : path.startsWith(href));

  const clock = (
    <div className="rounded-2xl border border-border bg-surface p-3" title="Simulated date. Move it forward to see the reminder ladder run.">
      <p className="eyebrow flex items-center gap-1.5">
        <CalendarClock className="size-3.5 text-haldi" aria-hidden /> Demo clock
      </p>
      <p className="mt-1.5 text-[15px] font-medium tracking-[-0.02em] text-ink figures">{fmtDate(today)}</p>
      <div className="mt-2.5 flex items-center gap-1">
        {[1, 7].map((d) => (
          <button
            key={d}
            type="button"
            disabled={!!busy}
            onClick={() => move(`+${d}`, { advance_days: d })}
            className="h-7 flex-1 rounded-full border border-border text-[12px] font-medium text-ink transition-colors hover:border-ink/25 disabled:opacity-50"
          >
            {busy === `+${d}` ? "…" : `+${d} ${d === 1 ? "day" : "days"}`}
          </button>
        ))}
        <button
          type="button"
          disabled={!!busy}
          onClick={() => move("reset", { reset: true })}
          aria-label="Reset demo date to today"
          className="flex size-7 shrink-0 items-center justify-center rounded-full border border-border text-ink-soft transition-colors hover:border-ink/25 hover:text-ink disabled:opacity-50"
        >
          <RotateCcw className="size-3.5" />
        </button>
      </div>
    </div>
  );

  return (
    <>
      {away && <AwaySheet move={away} close={() => setAway(null)} />}
      {/* Desktop: left sidebar */}
      <aside aria-label="App navigation" className="sticky top-0 hidden h-svh flex-col overflow-y-auto border-r border-border bg-paper px-4 py-5 lg:flex print:hidden">
        <Logo className="px-2" />
        <div className="mt-6 flex items-center gap-2.5 rounded-2xl border border-border bg-surface p-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-khata text-[14px] font-medium text-white">
            {business.name.slice(0, 1)}
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-[13px] font-medium text-ink">{business.name}</span>
            <span className="block truncate text-[12px] text-ink-soft">{business.owner_name}</span>
          </span>
        </div>
        <nav className="mt-6 flex flex-col gap-0.5" aria-label="App">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={cn(
                "flex items-center gap-2.5 rounded-xl px-3 py-2 text-[14px] transition-colors",
                isActive(n.href) ? "bg-surface text-ink shadow-[0_0_0_1px_var(--border)]" : "text-ink-soft hover:bg-paper-2 hover:text-ink",
              )}
            >
              <n.icon className="size-4" aria-hidden />
              {t(n.key)}
            </Link>
          ))}
        </nav>
        <div className="mt-auto space-y-3">
          <label className="flex items-center justify-between gap-2 px-3 text-[13px] text-ink-soft">
            {t("language")}
            <select value={lang} onChange={(e) => setLang(e.target.value as OwnerLang)} className="rounded-lg border border-border bg-surface px-2 py-1 text-[13px] text-ink" aria-label="Interface language">
              {OWNER_LANGS.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
            </select>
          </label>
          {clock}
          <button
            type="button"
            onClick={signOut}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[14px] text-ink-soft transition-colors hover:bg-paper-2 hover:text-ink"
          >
            <LogOut className="size-4" aria-hidden /> {t("signOut")}
          </button>
        </div>
      </aside>

      {/* Mobile and tablet: top bar */}
      <header className="sticky top-0 z-40 border-b border-border bg-paper/85 backdrop-blur-xl lg:hidden print:hidden">
        <div className="flex h-14 items-center gap-1 px-3 sm:gap-3 md:px-8">
          <Logo />
          <div className="ml-auto flex items-center gap-0.5 sm:gap-1.5">
            <div className="flex items-center gap-1 rounded-full border border-border bg-surface py-0.5 pr-0.5 pl-3">
              <span className="text-[12px] whitespace-nowrap text-ink figures">{fmtDate(today)}</span>
              <button
                type="button"
                disabled={!!busy}
                onClick={() => move("+1", { advance_days: 1 })}
                className="h-7 rounded-full px-2 text-[12px] font-medium text-ink hover:bg-paper-2 disabled:opacity-50"
              >
                {busy === "+1" ? "…" : "+1d"}
              </button>
              <button
                type="button"
                disabled={!!busy}
                onClick={() => move("+7", { advance_days: 7 })}
                className="h-7 rounded-full px-2 text-[12px] font-medium text-ink hover:bg-paper-2 disabled:opacity-50"
              >
                {busy === "+7" ? "…" : "+7d"}
              </button>
            </div>
            <Link
              href="/app/new"
              aria-label="New invoice"
              className="inline-flex size-9 items-center justify-center rounded-full bg-ink text-white transition-[background-color,transform] hover:bg-khata-deep active:scale-[0.97] sm:hidden"
            >
              <Mic className="size-4" />
            </Link>
            <button
              type="button"
              onClick={signOut}
              aria-label="Sign out"
              className="flex size-9 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-paper-2 hover:text-ink"
            >
              <LogOut className="size-4" />
            </button>
          </div>
        </div>
        <nav className="flex items-center justify-between gap-1 px-3 pb-2 sm:justify-start md:px-8" aria-label="App">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={cn(
                "rounded-full px-3 py-1.5 text-[13px] transition-colors",
                (n.href === "/app/new" || n.href === "/lab") && "hidden sm:block",
                isActive(n.href) ? "bg-surface text-ink shadow-[0_0_0_1px_var(--border)]" : "text-ink-soft hover:text-ink",
              )}
            >
              {t(n.key)}
            </Link>
          ))}
        </nav>
      </header>
    </>
  );
}
