import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="mx-auto flex h-16 w-full max-w-[1100px] items-center px-5 md:px-8">
        <Logo />
      </header>
      <main className="mx-auto flex w-full max-w-[1100px] flex-1 flex-col justify-center px-5 pb-24 md:px-8">
        <p className="eyebrow">404</p>
        <h1 className="mt-3 max-w-[30rem] text-[40px] leading-[1.03] tracking-[-0.045em] text-ink md:text-[56px]">This page is not in the ledger.</h1>
        <p className="mt-4 max-w-[30rem] text-[17px] leading-[1.6] text-ink-soft">
          The link may be old, or a pay or statement link may have been typed with a letter missing. Ask the supplier to send it again.
        </p>
        <div className="mt-8 flex flex-wrap gap-2.5">
          <Link href="/" className="inline-flex h-11 items-center rounded-full bg-ink px-5 text-[15px] font-medium text-white transition-[background-color,transform] hover:bg-khata-deep active:scale-[0.97]">
            Go to the home page
          </Link>
          <Link href="/login" className="inline-flex h-11 items-center rounded-full border border-border bg-surface px-5 text-[15px] text-ink transition-colors hover:border-ink/25">
            Open the demo ledger
          </Link>
        </div>
      </main>
    </div>
  );
}
