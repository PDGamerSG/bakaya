"use client";

import { createContext, useContext } from "react";
import { useRouter } from "next/navigation";
import { Languages, ShieldCheck } from "lucide-react";
import { buyerDate, languages, locale, t } from "@/lib/buyer-i18n";
import type { Lang } from "@/lib/templates";

const Language = createContext<Lang>("en-IN");

export function useBuyerText() {
  const lang = useContext(Language);
  return { lang, text: t.bind(null, lang), date: buyerDate.bind(null, lang) };
}

export function BuyerFrame({ lang, width, children }: { lang: Lang; width: string; children: React.ReactNode }) {
  const router = useRouter();
  return (
    <Language.Provider value={lang}>
      <main lang={locale(lang)} className={`mx-auto min-h-svh w-full px-4 pt-6 pb-16 sm:px-5 sm:pt-12 ${width}`}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <span className="font-semibold tracking-[-0.03em] text-ink">bakaya</span>
          <label className="flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-sm text-ink">
            <Languages className="size-4 text-ink-soft" aria-hidden />
            <span className="sr-only">{t(lang, "language")}</span>
            <select
              className="cursor-pointer bg-transparent"
              value={lang}
              onChange={(event) => {
                const params = new URLSearchParams(window.location.search);
                params.set("lang", event.target.value);
                router.replace(`?${params}`, { scroll: false });
              }}
            >
              {Object.entries(languages).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
            </select>
          </label>
        </div>
        {children}
      </main>
    </Language.Provider>
  );
}

export function TestNotice() {
  const { text } = useBuyerText();
  return (
    <p className="mt-4 flex items-start gap-2 rounded-xl border border-haldi/30 bg-haldi/[0.06] px-4 py-3 text-[13px] leading-[1.55] text-ink">
      <ShieldCheck className="mt-0.5 size-4 shrink-0 text-haldi" aria-hidden />
      {text("test")}
    </p>
  );
}
