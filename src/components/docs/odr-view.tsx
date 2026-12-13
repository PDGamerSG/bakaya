"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { useShell } from "@/components/app/shell";
import { api, fmtDate, inr } from "@/lib/client";
import { CaseClockView } from "./case-clock-view";
import { CheckRow, CopyButton, DocSection, DocState, Fields, OwnerReview, PrintButton } from "./doc-bits";

type Person = {
  name: string;
  contact_person?: string | null;
  email: string | null;
  mobile: string | null;
  gstin: string | null;
  address: string | null;
};

type AmountRow = {
  invoice_no: string;
  invoice_date: string;
  supply_status: string;
  due_date: string;
  invoice_amount: number;
  amount_received: number;
  credited: number;
  due_amount: number;
  due_interest: number;
  total_claim: number;
  interest_basis: string;
};

type OdrApplication = {
  portal: string;
  filing_channel: string;
  prepared_on: string;
  eligible: boolean;
  eligibility: { eligible: boolean; checks: { id: string; label: string; pass: boolean; detail: string }[]; flags: string[] };
  blockers: string[];
  application: {
    a_seller: {
      name: string;
      proprietor: string;
      udyam_registration_no: string;
      enterprise_category: string;
      nic_code: string;
      gstin: string | null;
      email: string | null;
      mobile: string | null;
      address: string | null;
      legal_representative: string | null;
      note?: string;
    };
    b_buyers: Person[];
    c_undertaking_buyer_details: string;
    owner_review: string[];
    d_brief_facts: string[];
    d_supporting_documents: { document: string; status: string }[];
    e_payments_received: { invoice_no: string; date: string; amount: number; mode: string | null }[];
    f_amount_due: {
      invoices: AmountRow[];
      totals: { invoice_amount: number; amount_received: number; credited: number; due_amount: number; due_interest: number; total_claim: number };
    };
    g_signature_and_id: { signatory: string; id_proof: string; place: string; date: string };
    h_representative: { applicable: boolean; needs: string[] };
    no_other_proceedings_undertaking: string;
  };
  timeline: {
    pre_msefc: { voluntary?: boolean; steps: { step: string; by?: string; extendable_to?: string }[]; advice: string };
    msefc: { steps: { step: string; by?: string }[]; note?: string };
    estimates_from?: string;
  };
  disclaimer: string;
};

export function OdrView({ buyerId }: { buyerId: string }) {
  const { version, today, refresh } = useShell();
  const [udyamDate, setUdyamDate] = useState("");
  const [d, setD] = useState<OdrApplication | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<OdrApplication>(`/api/buyers/${buyerId}/odr-application`)
      .then(setD)
      .catch((e: Error) => setError(`The application could not be prepared: ${e.message}`));
  }, [buyerId, version]);

  if (error || !d) return <DocState error={error} back={{ href: `/app/buyers/${encodeURIComponent(buyerId)}`, label: "Back to the buyer" }} />;

  const a = d.application;
  const facts = a.d_brief_facts.map((f, i) => `${i + 1}. ${f}`).join("\n");

  return (
    <div>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={`/app/buyers/${encodeURIComponent(buyerId)}`} className="inline-flex items-center gap-1.5 text-[14px] text-ink-soft transition-colors hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden /> Back to the buyer
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={d.portal}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-4 text-[14px] text-ink transition-colors hover:border-ink/25"
          >
            Open the ODR portal <ExternalLink className="size-3.5" aria-hidden />
          </a>
          <a
            href={`/api/buyers/${buyerId}/odr-bundle`}
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border px-4 text-[14px] text-ink transition-colors hover:border-ink/40"
          >
            Download filing bundle (ZIP)
          </a>
          <PrintButton />
        </div>
      </div>

      <article className="mx-auto max-w-[860px] rounded-2xl border border-border bg-surface px-5 py-8 sm:px-10 sm:py-10 print:max-w-none print:rounded-none print:border-0 print:bg-white print:p-0">
        <header className="pb-8 print:pb-4">
          <p className="eyebrow print:text-[9px]">
            Prepared on {fmtDate(d.prepared_on)} · {d.filing_channel}
          </p>
          <h1 className="mt-3 text-[28px] leading-[1.15] font-medium tracking-[-0.04em] text-ink md:text-[34px] print:text-[20px]">
            ODR application against {a.b_buyers.map((b) => b.name).join(", ")}
          </h1>
          <p className="mt-4 max-w-[42rem] text-[15px] leading-[1.65] text-ink-soft print:text-[11px]">
            This draft follows the indicative list in the ODR Scheme Guidelines. Check the details and invoice grouping against the portal before filing.
          </p>
        </header>

        <DocSection title={d.eligible ? "Supplier pre-check passed" : "Check supplier eligibility"}>
          <ul className="divide-y divide-border">
            {d.eligibility.checks.map((c) => (
              <CheckRow key={c.id} ok={c.pass} label={c.label} detail={c.detail} />
            ))}
          </ul>
          {d.eligibility.checks.some((c) => c.id === "udyam_date" && c.pass === null) && (
            <form
              className="mt-3 flex flex-wrap items-center gap-2 text-[13px] print:hidden"
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await api("/api/settings/udyam", { body: { registered_on: udyamDate } });
                  refresh();
                } catch (err) {
                  setError((err as Error).message);
                }
              }}
            >
              <label htmlFor="udyam-date" className="text-ink-soft">Udyam registration date</label>
              <input id="udyam-date" type="date" required value={udyamDate} onChange={(e) => setUdyamDate(e.target.value)} className="rounded-lg border border-border px-2 py-1 text-ink" />
              <button type="submit" className="rounded-full bg-ink px-3 py-1.5 text-white">Save</button>
            </form>
          )}
          {d.blockers.length > 0 && (
            <ul className="mt-4 space-y-2">
              {d.blockers.map((b) => (
                <li key={b} className="rounded-xl border border-haldi/30 bg-haldi/[0.06] px-3 py-2 text-[14px] leading-[1.6] text-ink print:border-black/20 print:bg-transparent print:text-[10.5px]">
                  {b}
                </li>
              ))}
            </ul>
          )}
          {d.eligibility.flags.map((f) => (
            <p key={f} className="mt-3 text-[13px] leading-[1.6] text-ink-soft print:text-[9.5px]">
              {f}
            </p>
          ))}
        </DocSection>

        <DocSection marker="(a)" title="Details of the seller">
          <Fields
            copy
            rows={[
              { label: "Name of enterprise", value: a.a_seller.name },
              { label: "Proprietor", value: a.a_seller.proprietor },
              { label: "Udyam registration no.", value: a.a_seller.udyam_registration_no },
              { label: "Category", value: a.a_seller.enterprise_category },
              { label: "NIC code", value: a.a_seller.nic_code },
              { label: "GSTIN", value: a.a_seller.gstin },
              { label: "Email", value: a.a_seller.email },
              { label: "Mobile", value: a.a_seller.mobile },
              { label: "Address", value: a.a_seller.address },
              { label: "Legal representative", value: a.a_seller.legal_representative },
            ]}
          />
          {a.a_seller.note && <Note>{a.a_seller.note}</Note>}
        </DocSection>

        <DocSection marker="(b)" title={a.b_buyers.length > 1 ? "Details of the buyers" : "Details of the buyer"}>
          <div className="space-y-6">
            {a.b_buyers.map((b) => (
              <Fields
                key={b.name}
                copy
                rows={[
                  { label: "Name", value: b.name },
                  { label: "Contact person", value: b.contact_person },
                  { label: "GSTIN", value: b.gstin },
                  { label: "Email", value: b.email },
                  { label: "Mobile", value: b.mobile },
                  { label: "Address", value: b.address },
                ]}
              />
            ))}
          </div>
        </DocSection>

        <OwnerReview fields={a.owner_review} />

        <DocSection marker="(c)" title="Undertaking on the buyer's details">
          <CopyBlock text={a.c_undertaking_buyer_details} label="undertaking" />
        </DocSection>

        <DocSection marker="(d)" title="Brief facts and supporting documents">
          <div className="flex items-start justify-between gap-3">
            <ol className="min-w-0 space-y-3">
              {a.d_brief_facts.map((f, i) => (
                <li key={i} className="grid grid-cols-[26px_minmax(0,1fr)] text-[15px] leading-[1.7] text-ink print:text-[11.5px]">
                  <span className="text-ink-soft figures">{i + 1}.</span>
                  <span>{f}</span>
                </li>
              ))}
            </ol>
            <CopyButton value={facts} label="brief facts" />
          </div>
          <h3 className="mt-6 mb-2 text-[14px] font-medium text-ink print:text-[11px]">Supporting documents</h3>
          <ul className="divide-y divide-border border-y border-border">
            {a.d_supporting_documents.map((doc) => (
              <li key={doc.document} className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 py-2.5 text-[14px] print:text-[11px]">
                <span className="text-ink">{doc.document}</span>
                <span
                  className={`text-[13px] print:text-[10px] ${
                    doc.status.startsWith("owner") ? "text-haldi" : doc.status.startsWith("generated") ? "text-stamp" : "text-ink-soft"
                  }`}
                >
                  {doc.status}
                </span>
              </li>
            ))}
          </ul>
        </DocSection>

        <DocSection marker="(e)" title="Payments received">
          {a.e_payments_received.length ? (
            <table className="w-full text-left text-[14px] figures print:text-[10.5px]">
              <thead>
                <tr className="border-b border-border text-[12px] text-ink-soft">
                  <th className="py-2 font-normal">Invoice</th>
                  <th className="py-2 font-normal">Date</th>
                  <th className="py-2 font-normal">Mode</th>
                  <th className="py-2 text-right font-normal">Amount</th>
                </tr>
              </thead>
              <tbody>
                {a.e_payments_received.map((p, i) => (
                  <tr key={i} className="border-b border-border">
                    <td className="py-2 font-mono text-[13px]">{p.invoice_no}</td>
                    <td className="py-2">{p.mode === "imported" ? "Confirm receipt date" : fmtDate(p.date)}</td>
                    <td className="py-2">{p.mode ?? "–"}</td>
                    <td className="py-2 text-right">{inr(p.amount, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-[14px] text-ink print:text-[11px]">No cash receipts are recorded for these invoices.</p>
          )}
        </DocSection>

        <DocSection marker="(f)" title="Amount due, with interest">
          <div tabIndex={0} className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-[14px] figures print:min-w-0 print:text-[10px]">
              <thead>
                <tr className="border-b border-border text-[12px] text-ink-soft print:text-[9px]">
                  <th className="py-2 pr-3 font-normal">Invoice</th>
                  <th className="py-2 pr-3 font-normal">Supply record</th>
                  <th className="py-2 pr-3 font-normal">Due</th>
                  <th className="py-2 pr-3 text-right font-normal">Invoice amount</th>
                  <th className="py-2 pr-3 text-right font-normal">Applied</th>
                  <th className="py-2 pr-3 text-right font-normal">Due amount</th>
                  <th className="py-2 pr-3 text-right font-normal">Interest</th>
                  <th className="py-2 text-right font-normal">Claim</th>
                </tr>
              </thead>
              <tbody>
                {a.f_amount_due.invoices.map((r) => (
                  <tr key={r.invoice_no} className="border-b border-border align-top" title={r.interest_basis}>
                    <td className="py-2.5 pr-3 font-mono text-[13px] print:text-[10px]">
                      {r.invoice_no}
                      <span className="block font-sans text-[12px] text-ink-soft print:text-[9px]">{fmtDate(r.invoice_date)}</span>
                    </td>
                    <td className="py-2.5 pr-3">{r.supply_status}</td>
                    <td className="py-2.5 pr-3">{fmtDate(r.due_date)}</td>
                    <td className="py-2.5 pr-3 text-right">{inr(r.invoice_amount)}</td>
                    <td className="py-2.5 pr-3 text-right">{inr(r.amount_received)}
                      {r.credited > 0 && <span className="block text-ink-soft">{inr(r.credited)} credited</span>}
                    </td>
                    <td className="py-2.5 pr-3 text-right">{inr(r.due_amount)}</td>
                    <td className="py-2.5 pr-3 text-right text-danger print:text-black">{inr(r.due_interest, 2)}</td>
                    <td className="py-2.5 text-right font-medium">{inr(r.total_claim, 2)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-border font-medium">
                  <td colSpan={3} className="py-2.5 pr-3 font-normal text-ink-soft">
                    Total
                  </td>
                  <td className="py-2.5 pr-3 text-right">{inr(a.f_amount_due.totals.invoice_amount)}</td>
                  <td className="py-2.5 pr-3 text-right">{inr(a.f_amount_due.totals.amount_received)}
                    {a.f_amount_due.totals.credited > 0 && <span className="block text-ink-soft">{inr(a.f_amount_due.totals.credited)} credited</span>}
                  </td>
                  <td className="py-2.5 pr-3 text-right">{inr(a.f_amount_due.totals.due_amount)}</td>
                  <td className="py-2.5 pr-3 text-right text-danger print:text-black">{inr(a.f_amount_due.totals.due_interest, 2)}</td>
                  <td className="py-2.5 text-right">{inr(a.f_amount_due.totals.total_claim, 2)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <ul className="mt-4 space-y-1 text-[13px] leading-[1.6] text-ink-soft print:text-[9px]">
            {a.f_amount_due.invoices.map((r) => (
              <li key={r.invoice_no}>
                <span className="font-mono">{r.invoice_no}</span>: {r.interest_basis}
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-[14px] text-ink print:text-[11px]">
            Total claim: <span className="text-[22px] font-medium tracking-[-0.03em] text-ink figures print:text-[14px]">{inr(a.f_amount_due.totals.total_claim, 2)}</span>
            <CopyButton value={a.f_amount_due.totals.total_claim.toFixed(2)} label="total claim" />
          </div>
        </DocSection>

        <DocSection marker="(g)" title="Signature and identity">
          <Fields
            copy
            rows={[
              { label: "Signatory", value: a.g_signature_and_id.signatory },
              { label: "ID proof", value: a.g_signature_and_id.id_proof },
              { label: "Place", value: a.g_signature_and_id.place },
              { label: "Date", value: fmtDate(a.g_signature_and_id.date) },
            ]}
          />
        </DocSection>

        <DocSection marker="(h)" title="Authorised representative">
          <p className="text-[14px] leading-[1.6] text-ink print:text-[11px]">
            {a.h_representative.applicable
              ? `A representative files for the seller. The portal needs their ${a.h_representative.needs.join(", ")}.`
              : `Confirm who will file. If you appoint a representative, check the requirements for their ${a.h_representative.needs.join(", ")}.`}
          </p>
        </DocSection>

        <DocSection title="Undertaking on other proceedings">
          <CopyBlock text={a.no_other_proceedings_undertaking} label="undertaking on other proceedings" />
        </DocSection>

        <DocSection title="What happens after filing">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-8 md:grid-cols-2 print:grid-cols-2 print:gap-4">
            <Timeline
              title={`Pre-MSEFC negotiation${d.timeline.pre_msefc.voluntary ? " (optional)" : ""}`}
              steps={d.timeline.pre_msefc.steps}
            />
            <Timeline title="Facilitation Council (MSEFC)" steps={d.timeline.msefc.steps} />
          </div>
          <Note>{d.timeline.pre_msefc.advice}</Note>
          {d.timeline.msefc.note && <p className="mt-2 text-[12px] leading-[1.6] text-ink-soft print:text-[9px]">{d.timeline.msefc.note}</p>}
          {d.timeline.estimates_from && (
            <p className="mt-2 text-[12px] text-ink-soft print:text-[9px]">Dates estimated from {d.timeline.estimates_from}.</p>
          )}
        </DocSection>

        <CaseClockView buyerId={buyerId} today={today} />

        <footer className="mt-4 border-t border-border pt-5 text-[13px] leading-[1.6] text-ink-soft print:text-[9.5px]">
          {d.disclaimer}
        </footer>
      </article>
    </div>
  );
}

function CopyBlock({ text, label }: { text: string; label: string }) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-xl border border-border bg-paper px-4 py-3 print:border-0 print:bg-transparent print:p-0">
      <p className="min-w-0 text-[14px] leading-[1.65] text-ink print:text-[11px]">{text}</p>
      <CopyButton value={text} label={label} />
    </div>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="mt-3 text-[13px] leading-[1.6] text-ink-soft print:text-[9.5px]">{children}</p>;
}

function Timeline({ title, steps }: { title: string; steps: { step: string; by?: string; extendable_to?: string }[] }) {
  return (
    <div>
      <h3 className="mb-3 text-[14px] font-medium text-ink print:text-[11px]">{title}</h3>
      <ol className="relative space-y-4 pl-6">
        <span aria-hidden className="absolute top-1.5 bottom-1.5 left-[5px] w-px bg-border" />
        {steps.map((s) => (
          <li key={s.step} className="relative text-[14px] leading-[1.5] text-ink print:text-[10.5px]">
            <span aria-hidden className="absolute top-[5px] -left-6 size-[11px] rounded-full border-2 border-carbon bg-surface print:border-black" />
            {s.step}
            {s.by && (
              <span className="block text-[13px] text-ink-soft figures print:text-[9.5px]">
                By {fmtDate(s.by)}
                {s.extendable_to ? `, extendable to ${fmtDate(s.extendable_to)}` : ""}
              </span>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
