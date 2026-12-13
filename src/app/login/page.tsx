"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { Logo } from "@/components/brand/logo";
import { api, LANG_NAME } from "@/lib/client";

type Demo = { id: string; name: string; owner_name: string; city: string; language: string };

const TRADE: Record<string, string> = {
  biz_utkal: "Handloom sarees and silk from Nuapatna, sold to wholesalers in Surat, Kolkata and Puri.",
  biz_kalinga: "Steel fabrication in Jagatpur, supplying structures to builders in Jharkhand and Odisha.",
  biz_gopalpur: "Spice mill in Berhampur, selling turmeric, chilli and masalas to grocers, hotels and exporters.",
  biz_chilika: "Software and IT services in Bhubaneswar, billing hospitals, banks and studios by milestone.",
};

const TILE: Record<string, string> = {
  biz_utkal: "bg-khata",
  biz_kalinga: "bg-ink",
  biz_gopalpur: "bg-stamp",
  biz_chilika: "bg-carbon",
};

export default function LoginPage() {
  const router = useRouter();
  const [demos, setDemos] = useState<Demo[] | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    api<{ business: { name?: string } | null; demo_accounts: Demo[] }>("/api/session")
      .then((r) => {
        setDemos(r.demo_accounts);
        setCurrent(r.business?.name ?? null);
      })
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
      <header className="mx-auto flex h-16 w-full max-w-[1100px] items-center justify-between px-5 md:px-8">
        <Logo />
        <span className="flex items-center gap-4">
          {current && (
            <Link href="/app" className="text-[14px] font-medium text-ink transition-colors hover:text-khata">Back to {current}</Link>
          )}
          <Link href="/" className="text-[14px] text-ink-soft transition-colors hover:text-ink">Back to home</Link>
        </span>
      </header>
      <main className="mx-auto flex w-full max-w-[1100px] flex-1 flex-col justify-center px-5 pb-20 md:px-8">
        <p className="eyebrow">Demo ledgers</p>
        <h1 className="mt-3 max-w-[34rem] text-[40px] leading-[1.03] tracking-[-0.045em] text-ink md:text-[56px]">Pick a ledger to open.</h1>
        <p className="mt-4 max-w-[34rem] text-[17px] leading-[1.6] text-ink-soft">
          Four demo businesses from Odisha (handloom, steel, spices, IT services), each with a year of trade and buyers who are late. You get your own private copy: move the
          demo clock, take payments and reset it without affecting anyone else. Payments are in test mode.
        </p>

        <div className="mt-12 grid gap-4 md:grid-cols-2">
          {(demos ?? [null, null]).map((d, i) =>
            d ? (
              <button
                key={d.id}
                type="button"
                onClick={() => open(d.id)}
                disabled={!!opening}
                className="group flex min-h-[240px] flex-col rounded-[20px] border border-border bg-surface p-6 text-left transition-[border-color,box-shadow,transform] duration-200 hover:border-ink/20 hover:shadow-[0_24px_48px_-28px_rgb(13_16_23/0.4)] active:scale-[0.99] disabled:opacity-70"
              >
                <span className="flex items-center justify-between">
                  <span className={`flex size-11 items-center justify-center rounded-2xl text-[18px] font-medium text-white ${TILE[d.id] ?? "bg-khata"}`}>
                    {d.name.slice(0, 1)}
                  </span>
                  <span className="rounded-full bg-paper px-2.5 py-1 text-[12px] text-ink-soft">
                    {d.city} · {LANG_NAME[d.language] ?? d.language}
                  </span>
                </span>
                <span className="mt-6 text-[24px] leading-[1.15] font-medium tracking-[-0.03em] text-ink">{d.name}</span>
                <span className="mt-1 text-[14px] text-ink-soft">{d.owner_name}</span>
                <span className="mt-4 max-w-[26rem] text-[14px] leading-[1.6] text-ink-soft">{TRADE[d.id]}</span>
                <span className="mt-auto flex items-center gap-1.5 pt-6 text-[14px] font-medium text-ink">
                  {opening === d.id ? "Opening…" : "Open this ledger"}
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
                </span>
              </button>
            ) : (
              <div key={i} className="min-h-[240px] animate-pulse rounded-[20px] bg-paper-2" />
            ),
          )}
        </div>
      </main>
    </div>
  );
}
