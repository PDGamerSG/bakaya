"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { useShell } from "@/components/app/shell";
import { api, fmtDate, inr, STAGE_LABEL } from "@/lib/client";
import { CheckRow, DocSection, DocState, Fields, PrintButton } from "./doc-bits";

type Party = {
  name: string;
  proprietor?: string;
  contact_name?: string;
  udyam_no?: string;
  category?: string;
  nic_code?: string;
  gstin?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
};

type Interest = {
  principal: number;
  dueDate: string;
  asOf: string;
  daysOverdue: number;
  bankRatePct: number;
  annualRatePct: number;
  monthlyRatePct: number;
  monthlyRests: number;
  extraDays: number;
  interest: number;
  totalDue: number;
  formula: string;
  workings: string;
  note: string;
  invoice_total?: number;
  paid?: number;
  outstanding_principal?: number;
  tranches?: { amount: number; until: string; interest: number }[];
};

type Packet = {
  title: string;
  generated_on: string;
  portal: string;
  recommended_route: string;
  claimant: Party;
  respondent: Party;
  statement_of_claim: string[];
  invoice_table: {
    number: string;
    date: string;
    acceptance_date: string;
    due_date: string;
    items: { description: string; qty: number; unit: string; rate: number; amount?: number }[];
    subtotal: number;
    gst_rate: number;
    gst_amount: number;
    total: number;
  }[];
  interest_computation: Interest;
  eligibility: { eligible: boolean; checks: { id: string; label: string; pass: boolean; detail: string }[]; flags: string[] };
  documents_to_attach: string[];
  annexures: {
    messages: { direction: string; stage: string | null; language: string; created_at: string; delivery?: { status: string } | null }[];
    calls: { id: string; status: string; outcome: string | null; promise_date?: string | null }[];
    demand_letter: { status: string; approved_at: string | null } | null;
    balance_confirmations?: { as_of: string; balance: number; confirmed_at: string | null; confirmed_by: string | null; disputed_note: string | null }[];
    audit_log: unknown[];
  };
  readiness: { id: string; label: string; ok: boolean }[];
  settlement_offer?: {
    as_of: string;
    full_claim: number;
    options: { id: string; label: string; amount: number; pay_by: string | null; waives: string }[];
    note: string;
  } | null;
  buyer_cost?: {
    applies: boolean;
    headline?: string;
    note?: string;
    items: { id: string; label: string; amount: number | null; date: string; status: string; basis: string }[];
  } | null;
  disclaimer: string;
};

export function PacketView({ id }: { id: string }) {
  const { version } = useShell();
  const [p, setP] = useState<Packet | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Packet>(`/api/invoices/${id}/packet`)
      .then(setP)
      .catch((e: Error) => setError(`The packet could not be prepared: ${e.message}`));
  }, [id, version]);

  if (error || !p) return <DocState error={error} />;

  const ic = p.interest_computation;
  const ready = p.readiness.filter((r) => r.ok).length;
  const msgsOut = p.annexures.messages.filter((m) => m.direction === "out").length;
  const msgsIn = p.annexures.messages.length - msgsOut;
  const bc = p.annexures.balance_confirmations ?? [];

  return (
    <div>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href={`/app/invoices/${id}`}
          className="inline-flex items-center gap-1.5 text-[14px] text-ink-soft transition-colors hover:text-ink"
        >
          <ArrowLeft className="size-4" aria-hidden /> Back to the invoice
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={p.portal}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-4 text-[14px] text-ink transition-colors hover:border-ink/25"
          >
            Open the ODR portal <ExternalLink className="size-3.5" aria-hidden />
          </a>
          <PrintButton />
        </div>
      </div>

      <article className="mx-auto max-w-[820px] rounded-2xl border border-border bg-surface px-5 py-8 sm:px-10 sm:py-10 print:max-w-none print:rounded-none print:border-0 print:bg-white print:p-0">
        <header className="pb-8 print:pb-4">
          <p className="eyebrow print:text-[9px]">
            Prepared on {fmtDate(p.generated_on)} for {p.claimant.name}
          </p>
          <h1 className="mt-3 text-[28px] leading-[1.15] font-medium tracking-[-0.04em] text-ink md:text-[34px] print:text-[20px]">
            {p.title}
          </h1>
          <p className="mt-4 max-w-[42rem] text-[15px] leading-[1.65] text-ink-soft print:text-[11px]">
            {p.recommended_route}
          </p>
        </header>

        <DocSection title={`Ready to file: ${ready} of ${p.readiness.length}`}>
          <ul className="divide-y divide-border">
            {p.readiness.map((r) => (
              <CheckRow key={r.id} ok={r.ok} label={r.label} />
            ))}
          </ul>
        </DocSection>

        <DocSection title="Parties">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-8 md:grid-cols-2 print:grid-cols-2 print:gap-4">
            <div>
              <h3 className="mb-2 text-[14px] font-medium text-ink print:text-[11px]">Claimant (supplier)</h3>
              <Fields
                rows={[
                  { label: "Name", value: p.claimant.name },
                  { label: "Proprietor", value: p.claimant.proprietor },
                  { label: "Udyam no.", value: p.claimant.udyam_no },
                  { label: "Category", value: p.claimant.category },
                  { label: "NIC code", value: p.claimant.nic_code },
                  { label: "GSTIN", value: p.claimant.gstin },
                  { label: "Address", value: p.claimant.address },
                  { label: "Phone", value: p.claimant.phone },
                  { label: "Email", value: p.claimant.email },
                ]}
              />
            </div>
            <div>
              <h3 className="mb-2 text-[14px] font-medium text-ink print:text-[11px]">Respondent (buyer)</h3>
              <Fields
                rows={[
                  { label: "Name", value: p.respondent.name },
                  { label: "Contact", value: p.respondent.contact_name },
                  { label: "GSTIN", value: p.respondent.gstin },
                  { label: "Address", value: p.respondent.address },
                  { label: "Phone", value: p.respondent.phone },
                  { label: "Email", value: p.respondent.email },
                ]}
              />
            </div>
          </div>
        </DocSection>

        <DocSection title="Statement of claim">
          <ol className="space-y-3">
            {p.statement_of_claim.map((para, i) => (
              <li key={i} className="grid grid-cols-[28px_minmax(0,1fr)] text-[15px] leading-[1.7] text-ink print:text-[11.5px]">
                <span className="text-ink-soft figures">{i + 1}.</span>
                <span>{para}</span>
              </li>
            ))}
          </ol>
        </DocSection>

        <DocSection title="Invoices">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-[14px] print:min-w-0 print:text-[10px]">
              <thead>
                <tr className="border-b border-border text-[12px] text-ink-soft print:text-[9px]">
                  <th className="py-2 pr-3 font-normal">Invoice</th>
                  <th className="py-2 pr-3 font-normal">Items</th>
                  <th className="py-2 pr-3 font-normal">Accepted</th>
                  <th className="py-2 pr-3 font-normal">Due</th>
                  <th className="py-2 pr-3 text-right font-normal">Subtotal</th>
                  <th className="py-2 pr-3 text-right font-normal">GST</th>
                  <th className="py-2 text-right font-normal">Total</th>
                </tr>
              </thead>
              <tbody className="figures">
                {p.invoice_table.map((r) => (
                  <tr key={r.number} className="border-b border-border align-top">
                    <td className="py-2.5 pr-3 font-mono text-[13px] print:text-[10px]">
                      {r.number}
                      <span className="block font-sans text-[12px] text-ink-soft print:text-[9px]">{fmtDate(r.date)}</span>
                    </td>
                    <td className="py-2.5 pr-3">
                      {r.items.map((it, i) => (
                        <span key={i} className="block">
                          {it.description}, {it.qty} {it.unit} × {inr(it.rate)}
                        </span>
                      ))}
                    </td>
                    <td className="py-2.5 pr-3">{fmtDate(r.acceptance_date)}</td>
                    <td className="py-2.5 pr-3">{fmtDate(r.due_date)}</td>
                    <td className="py-2.5 pr-3 text-right">{inr(r.subtotal)}</td>
                    <td className="py-2.5 pr-3 text-right">
                      {inr(r.gst_amount)} <span className="text-ink-soft">({r.gst_rate}%)</span>
                    </td>
                    <td className="py-2.5 text-right font-medium">{inr(r.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DocSection>

        <DocSection title="Interest under section 16">
          <p className="font-mono text-[14px] text-ink print:text-[10px]">{ic.formula}</p>
          <p className="mt-2 text-[14px] leading-[1.6] text-ink-soft print:text-[10px]">{ic.workings}</p>
          <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4 figures print:grid-cols-4">
            <Stat label="Principal outstanding" value={inr(ic.outstanding_principal ?? ic.principal)} />
            <Stat label="Days past due" value={String(ic.daysOverdue)} />
            <Stat label="Rate" value={`${ic.annualRatePct}% a year`} />
            <Stat label={`Interest to ${fmtDate(ic.asOf)}`} value={inr(ic.interest, 2)} accent />
          </dl>
          {ic.tranches && ic.tranches.length > 1 && (
            <table className="mt-5 w-full text-left text-[13px] figures print:text-[10px]">
              <thead>
                <tr className="border-b border-border text-[12px] text-ink-soft">
                  <th className="py-1.5 font-normal">Tranche</th>
                  <th className="py-1.5 font-normal">Accrues until</th>
                  <th className="py-1.5 text-right font-normal">Interest</th>
                </tr>
              </thead>
              <tbody>
                {ic.tranches.map((t, i) => (
                  <tr key={i} className="border-b border-border">
                    <td className="py-1.5">{inr(t.amount)}</td>
                    <td className="py-1.5">{fmtDate(t.until)}</td>
                    <td className="py-1.5 text-right">{inr(t.interest, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="mt-5 text-[15px] text-ink print:text-[11px]">
            Total claim now: <span className="font-medium figures">{inr(ic.totalDue, 2)}</span>, with further interest
            until payment.
          </p>
          <p className="mt-2 text-[13px] text-ink-soft print:text-[9px]">{ic.note}</p>
        </DocSection>

        <DocSection title="Eligibility of the claimant">
          <ul className="divide-y divide-border">
            {p.eligibility.checks.map((c) => (
              <CheckRow key={c.id} ok={c.pass} label={c.label} detail={c.detail} />
            ))}
          </ul>
          {p.eligibility.flags.map((f) => (
            <p key={f} className="mt-3 rounded-xl border border-haldi/30 bg-haldi/[0.06] px-3 py-2 text-[14px] leading-[1.6] text-ink print:border-black/20 print:bg-transparent print:text-[10px]">
              {f}
            </p>
          ))}
        </DocSection>

        <DocSection title="Documents to attach">
          <ul className="list-disc space-y-1.5 pl-5 text-[14px] leading-[1.6] text-ink marker:text-ink-soft print:text-[11px]">
            {p.documents_to_attach.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </DocSection>

        <DocSection title="Annexures">
          <Fields
            rows={[
              { label: "Messages", value: `${msgsOut} sent to the buyer, ${msgsIn} received` },
              {
                label: "Stages reached",
                value:
                  Array.from(new Set(p.annexures.messages.map((m) => m.stage).filter(Boolean) as string[]))
                    .map((s) => STAGE_LABEL[s] ?? s)
                    .join(", ") || null,
              },
              {
                label: "Voice calls",
                value: p.annexures.calls.length
                  ? p.annexures.calls
                      .map((c) => `${c.outcome ?? c.status}${c.promise_date ? `, promised ${fmtDate(c.promise_date)}` : ""}`)
                      .join("; ")
                  : "None made",
              },
              {
                label: "Demand letter",
                value: p.annexures.demand_letter
                  ? p.annexures.demand_letter.status === "approved"
                    ? `Approved${p.annexures.demand_letter.approved_at ? ` on ${fmtDate(p.annexures.demand_letter.approved_at)}` : ""}`
                    : "Drafted, not yet approved"
                  : "Not drafted",
              },
              {
                label: "Balance confirmations",
                value: bc.length
                  ? bc
                      .map((s) =>
                        s.confirmed_at
                          ? `${inr(s.balance)} confirmed by ${s.confirmed_by ?? "buyer"}`
                          : s.disputed_note
                            ? `Disputed: ${s.disputed_note}`
                            : `${inr(s.balance)} sent ${fmtDate(s.as_of)}, no answer yet`,
                      )
                      .join("; ")
                  : "None sent",
              },
              { label: "Audit log", value: `${p.annexures.audit_log.length} entries, every agent and owner action` },
            ]}
          />
        </DocSection>

        {p.settlement_offer && (
          <DocSection title="Settlement offer for the negotiation stage">
            <ul className="divide-y divide-border border-y border-border">
              {p.settlement_offer.options.map((o) => (
                <li key={o.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 py-3">
                  <span className="text-[14px] text-ink print:text-[11px]">
                    {o.label}
                    <span className="block text-[13px] text-ink-soft print:text-[9.5px]">
                      {o.pay_by ? `Pay by ${fmtDate(o.pay_by)} · ` : ""}waives {o.waives}
                    </span>
                  </span>
                  <span className="text-[18px] font-medium tracking-[-0.03em] text-ink figures print:text-[13px]">{inr(o.amount)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[13px] leading-[1.6] text-ink-soft print:text-[9.5px]">{p.settlement_offer.note}</p>
          </DocSection>
        )}

        {p.buyer_cost?.applies && (
          <DocSection title="What staying unpaid costs the buyer">
            {p.buyer_cost.headline && <p className="text-[15px] text-ink print:text-[11px]">{p.buyer_cost.headline}</p>}
            <ul className="mt-3 divide-y divide-border border-y border-border">
              {p.buyer_cost.items
                .filter((it) => it.status !== "not_applicable")
                .map((it) => (
                  <li key={it.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 py-3">
                    <span className="text-[14px] text-ink print:text-[10.5px]">
                      {it.label}
                      <span className="block text-[12px] text-ink-soft print:text-[9px]">{it.basis}</span>
                    </span>
                    <span className="text-[14px] text-ink figures print:text-[11px]">
                      {it.amount !== null ? inr(it.amount) : "–"}
                    </span>
                  </li>
                ))}
            </ul>
            {p.buyer_cost.note && (
              <p className="mt-3 text-[13px] leading-[1.6] text-ink-soft print:text-[9.5px]">{p.buyer_cost.note}</p>
            )}
          </DocSection>
        )}

        <footer className="mt-4 border-t border-border pt-5 text-[13px] leading-[1.6] text-ink-soft print:text-[9.5px]">
          {p.disclaimer}
        </footer>
      </article>
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div>
      <dt className="text-[12px] text-ink-soft print:text-[9px]">{label}</dt>
      <dd className={`mt-1.5 text-[22px] leading-none font-medium tracking-[-0.03em] print:text-[14px] print:text-black ${accent ? "text-danger" : "text-ink"}`}>
        {value}
      </dd>
    </div>
  );
}
