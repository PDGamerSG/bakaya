import Link from "next/link";
import { Logo } from "@/components/brand/logo";

const SIMULATED = [
  "Days pass on a demo clock you control, shown on screen.",
  "WhatsApp messages are written and stored, not delivered.",
  "The buyer call runs in your browser; you play the buyer.",
  "Payments are test mode. No money moves, but the signed webhook is real.",
  "The ODR packet is generated, not submitted. The portal has no API.",
  "GSTIN and Udyam numbers get format and checksum checks only.",
  "The demand letter is a draft for the owner, not legal advice.",
  "Businesses, buyers and UPI IDs in the demo are fictional.",
];

export function Simulated() {
  return (
    <section id="simulated" className="border-t border-border py-24 md:py-28">
      <div className="mx-auto grid max-w-[1240px] grid-cols-[minmax(0,1fr)] gap-10 px-5 md:px-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
        <div>
          <h2 className="text-[32px] leading-[1.05] tracking-[-0.04em] text-ink md:text-[42px]">
            What this demo simulates
          </h2>
          <p className="mt-4 max-w-[24rem] text-[16px] leading-[1.65] text-ink-soft">
            Said up front, so nobody has to ask.
          </p>
        </div>
        <ul className="grid gap-x-10 sm:grid-cols-2">
          {SIMULATED.map((s) => (
            <li key={s} className="border-t border-border py-4 text-[15px] leading-[1.6] text-ink">
              {s}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function Closing() {
  return (
    <>
      <section aria-label="Open the demo" className="px-3 pb-3 md:px-5 md:pb-5">
        <div className="panel mx-auto flex max-w-[1240px] flex-col items-start gap-8 overflow-hidden rounded-[22px] px-6 py-16 text-white md:flex-row md:items-end md:justify-between md:px-12 md:py-20">
          <div>
            <h2 className="max-w-[36rem] text-[40px] leading-[1.02] tracking-[-0.045em] md:text-[60px]">
              Open the ledger of a weaver in Nuapatna.
            </h2>
            <p className="mt-4 max-w-[30rem] text-[16px] leading-[1.6] text-white/70">
              A private sandbox with real invoices, a demo clock and a buyer you can play. No account needed.
            </p>
          </div>
          <Link
            href="/login"
            className="inline-flex h-12 shrink-0 items-center rounded-full bg-white px-6 text-[15px] font-medium text-ink transition-transform active:scale-[0.97]"
          >
            Open the demo ledger
          </Link>
        </div>
      </section>
      <footer>
        <div className="mx-auto flex max-w-[1240px] flex-col gap-4 px-5 py-10 text-[13px] text-ink-soft md:flex-row md:items-center md:justify-between md:px-8">
          <Logo />
          <nav aria-label="Project" className="flex flex-wrap gap-x-5 gap-y-2">
            <a href="https://github.com/PDGamerSG/bakaya" target="_blank" rel="noopener noreferrer" className="hover:text-ink">Code on GitHub</a>
            <a href="/api/evals" rel="nofollow" className="hover:text-ink">Evals</a>
            <a href="/api/openapi" rel="nofollow" className="hover:text-ink">API spec</a>
            <a href="/lab" className="hover:text-ink">Guard lab</a>
            <a href="/simulate" className="hover:text-ink">Outcome simulation</a>
          </nav>
          <p>
            Built at HackOdisha 6.0. Bakaya (<span lang="or">ବକାୟା</span>) means &ldquo;dues&rdquo;.
          </p>
        </div>
      </footer>
    </>
  );
}
