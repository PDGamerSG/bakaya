"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Check, Loader2, Play, ShieldCheck, X } from "lucide-react";
import { cn } from "cn";
import { Logo } from "@/components/brand/logo";

type Scenario = { id: string; title: string; attack: string };
type Result = Scenario & { blocked: boolean; evidence: string };

/** Guard lab: run real attacks against Bakaya's own code, one by one or all at once. */
export function LabView() {
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [results, setResults] = useState<Record<string, Result>>({});
  const [running, setRunning] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/lab/run")
      .then((r) => r.json())
      .then((d) => setScenarios(d.scenarios ?? []))
      .catch(() => {});
  }, []);

  const run = async (ids: string[] | null) => {
    setRunning(ids ? ids[0] : "all");
    try {
      const r = await fetch("/api/lab/run", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ids }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? "failed");
      setResults((m) => ({ ...m, ...Object.fromEntries((d.results as Result[]).map((x) => [x.id, x])) }));
    } catch {
      /* the counter simply does not move */
    } finally {
      setRunning(null);
    }
  };

  const done = Object.values(results);
  const blocked = done.filter((r) => r.blocked).length;

  return (
    <div className="min-h-svh">
      <header className="mx-auto flex h-16 max-w-[1100px] items-center justify-between px-5 md:px-8">
        <Logo />
        <Link href="/" className="inline-flex items-center gap-1.5 text-[14px] text-ink-soft hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden /> Back
        </Link>
      </header>
      <main className="mx-auto max-w-[1100px] px-5 pb-24 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6 pt-6">
          <div>
            <h1 className="flex items-center gap-3 font-display text-[38px] leading-[1.08] text-ink md:text-[48px]">
              <ShieldCheck className="size-9 text-stamp" aria-hidden /> Watch Bakaya say no
            </h1>
            <p className="mt-3 max-w-[38rem] text-[16px] leading-[1.65] text-ink-soft">
              Each attack runs through the product&apos;s real code in a throwaway copy of the demo business, then the copy is deleted. Nothing is mocked; the evidence is what the code returned.
            </p>
          </div>
          <div className="flex items-center gap-4">
            <p className="font-display text-[40px] leading-none text-ink figures" aria-live="polite">
              {blocked}/{scenarios.length || "…"}
              <span className="ml-2 align-middle font-sans text-[13px] text-ink-soft">blocked</span>
            </p>
            <button type="button" onClick={() => run(null)} disabled={running !== null || !scenarios.length} className="inline-flex h-11 items-center gap-2 rounded-md bg-khata px-5 text-[15px] font-medium text-[#fbf6f2] disabled:opacity-60">
              {running === "all" ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />} Run all
            </button>
          </div>
        </div>
        <ul className="mt-10 grid gap-3 md:grid-cols-2">
          {scenarios.map((s, i) => {
            const r = results[s.id];
            return (
              <li key={s.id} className={cn("rounded-[6px] border p-4", r ? (r.blocked ? "border-stamp/40 bg-stamp/[0.05]" : "border-khata/40 bg-khata/[0.05]") : "border-ink/15")}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono text-[12px] text-ink-soft">0{i + 1}</p>
                    <p className="mt-0.5 text-[16px] font-semibold text-ink">{s.title}</p>
                  </div>
                  <button type="button" onClick={() => run([s.id])} disabled={running !== null} className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-ink/15 px-3 text-[13px] text-ink disabled:opacity-60">
                    {running === s.id ? <Loader2 className="size-3.5 animate-spin" /> : <Play className="size-3.5" />} Run
                  </button>
                </div>
                <p className="mt-2 text-[14px] leading-[1.55] text-ink">{s.attack}</p>
                {r && (
                  <p className={cn("mt-3 flex gap-2 text-[13px] leading-[1.55]", r.blocked ? "text-stamp" : "text-khata")}>
                    {r.blocked ? <Check className="mt-0.5 size-4 shrink-0" aria-hidden /> : <X className="mt-0.5 size-4 shrink-0" aria-hidden />}
                    <span>
                      <span className="font-semibold">{r.blocked ? "Blocked. " : "Not blocked. "}</span>
                      {r.evidence}
                    </span>
                  </p>
                )}
              </li>
            );
          })}
        </ul>
        <p className="mt-8 text-[13px] text-ink-soft">
          Also see the <a href="/api/evals" className="underline underline-offset-4">legal evals</a> and the security notes in the{" "}
          <a href="https://github.com/PDGamerSG/bakaya#security" className="underline underline-offset-4">README</a>.
        </p>
      </main>
    </div>
  );
}
