"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Logo } from "@/components/brand/logo";
import { api, LANG_NAME } from "@/lib/client";

type Demo = { id: string; name: string; owner_name: string; city: string; language: string };

const TRADE: Record<string, string> = {
  biz_utkal: "Handloom sarees and silk from Nuapatna, sold to wholesalers in Surat, Kolkata and Puri.",
  biz_kalinga: "Steel fabrication in Jagatpur, supplying structures to builders in Jharkhand and Odisha.",
};

const COVER: Record<string, string> = {
  biz_utkal: "cloth",
  biz_kalinga: "bg-carbon",
};

export default function LoginPage() {
  const router = useRouter();
  const [demos, setDemos] = useState<Demo[] | null>(null);
  const [opening, setOpening] = useState<string | null>(null);

  useEffect(() => {
    api<{ business: unknown; demo_accounts: Demo[] }>("/api/session")
      .then((r) => setDemos(r.demo_accounts))
      .catch((e) => toast.error((e as Error).message));
  }, []);

  const open = async (id: string) => {
    setOpening(id);
    try {
      // Each visitor gets a private copy of the ledger, so nobody else's clicks change it.
      // If the demo is busy (503), fall back to the shared account.
      try {
        await api("/api/demo/start", { body: { template: id } });
      } catch (e) {
        if ((e as Error & { status?: number }).status !== 503) throw e;
        await api("/api/session", { body: { business_id: id } });
      }
      router.push("/app");
    } catch (e) {
      toast.error((e as Error).message);
      setOpening(null);
    }
  };

  return (
    <div className="flex min-h-svh flex-col">
      <header className="mx-auto flex h-16 w-full max-w-[1100px] items-center px-5 md:px-8">
        <Logo />
      </header>
      <main className="mx-auto flex w-full max-w-[1100px] flex-1 flex-col justify-center px-5 pb-20 md:px-8">
        <h1 className="max-w-[34rem] font-display text-[38px] leading-[1.08] tracking-[-0.015em] text-ink md:text-[48px]">
          Pick a ledger to open.
        </h1>
        <p className="mt-4 max-w-[32rem] text-[17px] leading-[1.6] text-ink-soft">
          Two demo businesses from Cuttack district, with buyers who are late. You get your own private copy: move
          the demo clock, take payments and reset it without affecting anyone else. Payments are in test mode.
        </p>

        <div className="mt-12 grid gap-6 md:grid-cols-2">
          {(demos ?? [null, null]).map((d, i) =>
            d ? (
              <button
                key={d.id}
                type="button"
                onClick={() => open(d.id)}
                disabled={!!opening}
                className="group relative flex min-h-[260px] flex-col overflow-hidden rounded-[6px] text-left text-[#fbf6f2] shadow-[0_30px_60px_-36px_rgb(28_35_64/0.7)] transition-transform duration-300 ease-out hover:-translate-y-1 active:scale-[0.99] disabled:opacity-70"
              >
                <span className={`absolute inset-0 ${COVER[d.id] ?? "cloth"}`} aria-hidden />
                {/* spine */}
                <span aria-hidden className="absolute inset-y-0 left-0 w-7 bg-black/20" />
                <span aria-hidden className="absolute inset-y-0 left-7 w-px bg-white/15" />
                <span className="relative flex flex-1 flex-col py-7 pr-7 pl-12">
                  <span className="text-[13px] text-[#fbf6f2]/70">
                    {d.city} · writes in {LANG_NAME[d.language] ?? d.language}
                  </span>
                  <span className="mt-3 font-display text-[30px] leading-[1.1]">{d.name}</span>
                  <span className="mt-1 text-[15px] text-[#fbf6f2]/85">{d.owner_name}</span>
                  <span className="mt-6 max-w-[26rem] text-[14px] leading-[1.6] text-[#fbf6f2]/75">{TRADE[d.id]}</span>
                  <span className="mt-auto pt-6 text-[14px] font-medium">
                    {opening === d.id ? "Opening…" : "Open this ledger"}
                  </span>
                </span>
              </button>
            ) : (
              <div key={i} className="min-h-[260px] animate-pulse rounded-[6px] bg-paper-2" />
            ),
          )}
        </div>
      </main>
    </div>
  );
}
