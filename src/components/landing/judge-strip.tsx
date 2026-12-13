"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "cn";

/**
 * "Judge it in two minutes": numbered stops that open a private sandbox and
 * land on the right screen, plus honest provider badges read from
 * /api/config (live, or running on the built-in fallback).
 */
type Stop = { n: number; title: string; body: string; go: "tour" | "call" | "evals" | "lab" | "portal" | "chat" | "money" };

const STOPS: Stop[] = [
  { n: 1, title: "Run the guided demo", body: "Seven clicks: a spoken sale to a filed case and a paid invoice. Then press +7 days and see what the agent did.", go: "tour" },
  { n: 2, title: "Tell Bakaya a sale", body: "In the owner chat, send a sale or “same as last time”, confirm with HAAN, ask who owes most.", go: "chat" },
  { n: 3, title: "Get paid on a call", body: "Start the AI call, send the pay link, pay as the buyer, hear it confirm.", go: "call" },
  { n: 4, title: "See the money", body: "Twelve months of DSO and collection effectiveness, buyer grades, who to chase today.", go: "money" },
  { n: 5, title: "Be the buyer", body: "One page in the buyer's language: interest so far, pay, schedule, AutoPay, your data.", go: "portal" },
  { n: 6, title: "Watch it say no", body: "Prompt injection, forged webhooks, a tampered audit log, disguised uploads: each blocked, live.", go: "lab" },
  { n: 7, title: "Check the law", body: "Due dates, interest and limitation computed live against hand-worked values.", go: "evals" },
];

type Providers = Record<string, boolean | string>;
const PROVIDER_LABEL: Record<string, string> = { claude: "Claude", sarvam: "Sarvam voice", gnani_stt: "Gnani Prisma STT", gnani_tts: "Gnani Timbre TTS", gnani_llm: "Gnani Evon", sarvam_llm: "Sarvam LLM", gnani_voice_clone: "Gnani voice cloning", featherless: "Featherless", razorpay: "Razorpay", whatsapp: "WhatsApp" };

export function JudgeStrip() {
  const router = useRouter();
  const [busy, setBusy] = useState<number | null>(null);
  const [providers, setProviders] = useState<Providers | null>(null);

  useEffect(() => {
    fetch("/api/config")
      .then((r) => r.json())
      .then((d) => setProviders(d.providers ?? null))
      .catch(() => {});
  }, []);

  const open = async (s: Stop) => {
    if (s.go === "evals") return window.open("/api/evals", "_blank");
    if (s.go === "lab") return router.push("/lab");
    setBusy(s.n);
    try {
      const start = await fetch("/api/demo/start", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ template: "biz_utkal" }) });
      if (!start.ok && start.status !== 503) throw new Error("start");
      if (start.status === 503) await fetch("/api/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ business_id: "biz_utkal" }) });
      if (s.go === "tour") return router.push("/app");
      if (s.go === "chat") return router.push("/app/inbox");
      if (s.go === "money") return router.push("/app/reports");
      const invoices = (await (await fetch("/api/invoices")).json()).invoices as { id: string; number: string; buyer_id: string; status: string }[];
      const target = invoices.find((i) => i.number.endsWith("052")) ?? invoices.find((i) => i.status !== "paid");
      if (!target) return router.push("/app");
      if (s.go === "call") return router.push(`/app/invoices/${target.id}#call`);
      const p = await (await fetch(`/api/buyers/${target.buyer_id}/portal`)).json();
      router.push(`/portal/${p.token}`);
    } catch {
      router.push("/login");
    } finally {
      setBusy(null);
    }
  };

  return (
    <section aria-labelledby="judge-h" className="py-20 md:py-24">
      <div className="mx-auto max-w-[1240px] px-5 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="judge-h" className="text-[32px] leading-[1.05] tracking-[-0.04em] text-ink md:text-[42px]">
            Judge it in two minutes
          </h2>
          <p className="text-[14px] text-ink-soft">No account. Each visitor gets a private sandbox.</p>
        </div>
        <ol className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {STOPS.map((s) => (
            <li key={s.n}>
              <button
                type="button"
                onClick={() => open(s)}
                disabled={busy !== null}
                className="group flex h-full w-full flex-col rounded-2xl border border-border bg-surface p-5 text-left transition-[border-color,transform,box-shadow] hover:border-ink/20 hover:shadow-[0_12px_32px_-20px_rgb(13_16_23/0.35)] active:scale-[0.98] disabled:opacity-70"
              >
                <span className="flex items-center gap-2 font-mono text-[12px] text-carbon">
                  {busy === s.n ? <Loader2 className="size-3.5 animate-spin" /> : `0${s.n}`}
                </span>
                <span className="mt-6 text-[16px] font-medium tracking-[-0.01em] text-ink">{s.title}</span>
                <span className="mt-1 text-[13px] leading-[1.55] text-ink-soft">{s.body}</span>
              </button>
            </li>
          ))}
        </ol>
        {providers && (
          <div className="mt-6 flex flex-wrap items-center gap-2 text-[12px]">
            <span className="text-ink-soft">Right now:</span>
            {Object.entries(PROVIDER_LABEL).map(([k, label]) => {
              const live = providers[k] === true;
              return (
                <span key={k} className={cn("rounded-full px-2.5 py-1", live ? "bg-stamp/10 text-stamp" : "bg-paper-2 text-ink-soft")} title={live ? "Connected" : "Not connected: the built-in fallback runs instead"}>
                  {label}: {live ? "live" : "fallback"}
                </span>
              );
            })}
            <span className="text-ink-soft">Money and law never depend on these: they are code.</span>
          </div>
        )}
      </div>
    </section>
  );
}

const ROWS: { label: string; cells: [string, string, string, string] }[] = [
  { label: "Who does the chasing", cells: ["The owner, by phone, between work", "An agency, for a cut of what it recovers", "Nobody until the owner files", "An agent in the buyer's language, every day"] },
  { label: "Interest under s.16", cells: ["Rarely asked for", "Usually traded away", "Claimed on the form", "Computed daily, shown to the buyer"] },
  { label: "Buyer's own cost of paying late", cells: ["Unknown", "Unused", "Unused", "Day 45, 43B(h), GST 180-day: used as leverage"] },
  { label: "Settling without a fight", cells: ["Ad hoc", "Discounts the claim", "Mediation after filing", "Offers and plans inside your limits, before filing"] },
  { label: "If it goes to the council", cells: ["Start from scratch", "Separate lawyer", "Fill the form by hand", "ODR application, letter and log already built"] },
  { label: "Cost", cells: ["The owner's time", "A cut of the recovery", "Free, slow", "Cents of AI per invoice, shown on the dashboard"] },
];

export function CompareSection() {
  return (
    <section id="compare" className="border-t border-border py-24 md:py-28">
      <div className="mx-auto max-w-[1240px] px-5 md:px-8">
        <h2 className="max-w-[40rem] text-[36px] leading-[1.04] tracking-[-0.04em] text-ink md:text-[50px]">How small suppliers chase dues today</h2>
        <div tabIndex={0} className="mt-10 overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse text-left text-[14px]">
            <thead>
              <tr className="border-b border-ink/15 text-[13px] text-ink-soft">
                <th className="py-3 pr-4 font-normal"><span className="sr-only">What is compared</span></th>
                <th className="py-3 pr-4 font-normal">Chasing yourself</th>
                <th className="py-3 pr-4 font-normal">Collection agency</th>
                <th className="py-3 pr-4 font-normal">Filing on the portal alone</th>
                <th className="py-3 font-semibold text-carbon">Bakaya</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r.label} className="border-b border-ink/10 align-top">
                  <th scope="row" className="py-3.5 pr-4 text-[14px] font-semibold text-ink">
                    {r.label}
                  </th>
                  {r.cells.map((c, i) => (
                    <td key={i} className={cn("py-3.5 pr-4 leading-[1.55]", i === 3 ? "font-medium text-ink" : "text-ink-soft")}>
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
