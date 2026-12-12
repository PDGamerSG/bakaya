"use client";

import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="mx-auto flex h-16 w-full max-w-[1100px] items-center px-5 md:px-8">
        <Logo />
      </header>
      <main className="mx-auto flex w-full max-w-[1100px] flex-1 flex-col justify-center px-5 pb-24 md:px-8">
        <p className="eyebrow text-danger">Something broke</p>
        <h1 className="mt-3 max-w-[30rem] text-[40px] leading-[1.03] tracking-[-0.045em] text-ink md:text-[56px]">This page did not load.</h1>
        <p className="mt-4 max-w-[30rem] text-[17px] leading-[1.6] text-ink-soft">
          Nothing in your ledger changed. Try again; if it keeps happening, go back to the home page.
          {error.digest && <span className="mt-2 block font-mono text-[12px] text-ink-soft/80">Reference {error.digest}</span>}
        </p>
        <div className="mt-8 flex flex-wrap gap-2.5">
          <button type="button" onClick={reset} className="inline-flex h-11 items-center rounded-full bg-ink px-5 text-[15px] font-medium text-white transition-[background-color,transform] hover:bg-khata-deep active:scale-[0.97]">
            Try again
          </button>
          <Link href="/" className="inline-flex h-11 items-center rounded-full border border-border bg-surface px-5 text-[15px] text-ink transition-colors hover:border-ink/25">
            Go to the home page
          </Link>
        </div>
      </main>
    </div>
  );
}
