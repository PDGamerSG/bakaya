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
    <section id="simulated" className="border-t border-ink/10 py-24 md:py-28">
      <div className="mx-auto grid max-w-[1200px] grid-cols-[minmax(0,1fr)] gap-10 px-5 md:px-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
        <div>
          <h2 className="font-display text-[32px] leading-[1.1] tracking-[-0.015em] text-ink md:text-[38px]">
            What this demo simulates
          </h2>
          <p className="mt-4 max-w-[24rem] text-[16px] leading-[1.65] text-ink-soft">
            Said up front, so nobody has to ask.
          </p>
        </div>
        <ul className="grid gap-x-10 sm:grid-cols-2">
          {SIMULATED.map((s) => (
            <li key={s} className="border-t border-ink/10 py-4 text-[15px] leading-[1.6] text-ink">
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
    <section className="cloth text-[#fbf6f2]">
      <div className="mx-auto flex max-w-[1200px] flex-col items-start gap-8 px-5 py-24 md:flex-row md:items-end md:justify-between md:px-8 md:py-28">
        <h2 className="max-w-[36rem] font-display text-[40px] leading-[1.05] tracking-[-0.015em] md:text-[56px]">
          Open the ledger of a weaver in Nuapatna.
        </h2>
        <Link
          href="/login"
          className="inline-flex h-12 shrink-0 items-center rounded-md bg-[#fbf6f2] px-6 text-[15px] font-medium text-khata-deep transition-transform active:scale-[0.97]"
        >
          Open the demo ledger
        </Link>
      </div>
      <footer className="border-t border-white/15">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-4 px-5 py-8 text-[13px] text-[#fbf6f2]/70 md:flex-row md:items-center md:justify-between md:px-8">
          <Logo tone="paper" />
          <nav aria-label="Project" className="flex flex-wrap gap-x-5 gap-y-2">
            <a href="https://github.com/PDGamerSG/bakaya" target="_blank" rel="noopener noreferrer" className="hover:text-[#fbf6f2]">Code on GitHub</a>
            <a href="/api/evals" className="hover:text-[#fbf6f2]">Evals</a>
            <a href="/api/openapi" className="hover:text-[#fbf6f2]">API spec</a>
            <a href="/lab" className="hover:text-[#fbf6f2]">Guard lab</a>
            <a href="/simulate" className="hover:text-[#fbf6f2]">Outcome simulation</a>
          </nav>
          <p>Built at HackOdisha 6.0. Bakaya means &ldquo;dues&rdquo; in Hindi and Odia.</p>
        </div>
      </footer>
    </section>
  );
}
