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
  const [error, setError] = useState(false);
  const [running, setRunning] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/lab/run")
      .then((r) => r.json())
      .then((d) => setScenarios(d.scenarios ?? []))
      .catch(() => {});
  }, []);

  const run = async (ids: string[] | null) => {
    setRunning(ids ? ids[0] : "all");
    setError(false);
    setResults((m) => ids ? Object.fromEntries(Object.entries(m).filter(([id]) => !ids.includes(id))) : {});
    try {
      const r = await fetch("/api/lab/run", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/x-ndjson" },
        body: JSON.stringify({ ids }),
      });
      if (!r.ok || !r.body) throw new Error("Run failed");
      const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      let received = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const lines = (buffer + value).split("\n");
        buffer = lines.pop()!;
        for (const line of lines) {
          const result: Result = JSON.parse(line);
          setResults((m) => ({ ...m, [result.id]: result }));
          received++;
        }
      }
      if (received !== (ids ?? scenarios).length) setError(true);
    } catch {
      setError(true);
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
            <h1 className="flex items-center gap-3 text-[28px] leading-[1.1] font-medium tracking-[-0.04em] text-ink md:text-[34px]">
              <ShieldCheck className="size-7 shrink-0 text-stamp md:size-8" aria-hidden /> Watch Bakaya say no
            </h1>
            <p className="mt-3 max-w-[38rem] text-[15px] leading-[1.65] text-ink-soft">
              Each attack runs through the product&apos;s real code in a throwaway copy of the demo business, then the copy is deleted. Nothing is mocked; the evidence is what the code returned.
            </p>
          </div>
          <div className="flex items-center gap-4">
            <p className="text-[40px] leading-none font-medium tracking-[-0.04em] text-ink figures" aria-live="polite">
              {blocked}/{scenarios.length || "…"}
              <span className="ml-2 align-middle font-mono text-[11px] tracking-[0.08em] text-ink-soft uppercase">blocked</span>
            </p>
            <button type="button" onClick={() => run(null)} disabled={running !== null || !scenarios.length} className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-[15px] font-medium text-white transition-colors hover:bg-khata-deep disabled:opacity-60">
              {running === "all" ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />} Run all
            </button>
          </div>
        </div>
        {error && <p role="alert" className="mt-4 text-danger">The run did not finish. Please try again.</p>}
        <ul className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2">
          {scenarios.map((s, i) => {
            const r = results[s.id];
            return (
              <li key={s.id} className={cn("rounded-2xl border p-5 md:p-6", r ? (r.blocked ? "border-stamp/30 bg-surface" : "border-danger/30 bg-surface") : "border-border bg-surface")}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="eyebrow">Attack {String(i + 1).padStart(2, "0")}</p>
                    <p className="mt-1.5 text-[15px] font-medium text-ink">{s.title}</p>
                  </div>
                  <button type="button" onClick={() => run([s.id])} disabled={running !== null} className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 text-[13px] text-ink transition-colors hover:border-ink/25 disabled:opacity-60">
                    {running === s.id || (running === "all" && !r) ? <Loader2 className="size-3.5 animate-spin" /> : <Play className="size-3.5" />} Run
                  </button>
                </div>
                <p className="mt-2 text-[13px] leading-[1.55] text-ink-soft">{s.attack}</p>
                {r && (
                  <p className={cn("mt-3 flex gap-2 text-[13px] leading-[1.55]", r.blocked ? "text-stamp" : "text-danger")}>
                    {r.blocked ? <Check className="mt-0.5 size-4 shrink-0" aria-hidden /> : <X className="mt-0.5 size-4 shrink-0" aria-hidden />}
                    <span>
                      <span className="font-medium">{r.blocked ? "Blocked. " : "Not blocked. "}</span>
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
