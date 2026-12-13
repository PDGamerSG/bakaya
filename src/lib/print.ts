import { indiaDate, supplyStatus } from "./filing-evidence";
/**
 * Printable documents (open in the browser, print or save as PDF): the tax
 * invoice with its MSMED Act payment terms, the demand letter, and the ODR
 * application. Pure HTML builders. Every value from the database is escaped;
 * buyer names and letter text can contain anything.
 */

export function esc(v: unknown): string {
  return String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const inr = (n: number) => `₹${Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function below1000(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const rest = r < 20 ? ONES[r] : `${TENS[Math.floor(r / 10)]}${r % 10 ? ` ${ONES[r % 10]}` : ""}`;
  return [h ? `${ONES[h]} Hundred` : "", rest].filter(Boolean).join(" ");
}

/** Indian numbering: 3,27,816.87 → "Rupees Three Lakh Twenty Seven Thousand Eight Hundred Sixteen and Eighty Seven Paise Only". */
export function rupeesInWords(amount: number): string {
  const rupees = Math.floor(Math.round(amount * 100) / 100);
  const paise = Math.round((amount - rupees) * 100);
  const parts: string[] = [];
  let n = rupees;
  const crore = Math.floor(n / 1e7);
  n %= 1e7;
  const lakh = Math.floor(n / 1e5);
  n %= 1e5;
  const thousand = Math.floor(n / 1000);
  n %= 1000;
  if (crore) parts.push(`${crore >= 1000 ? rupeesInWords(crore).replace(/^Rupees | Only$/g, "") : below1000(crore)} Crore`);
  if (lakh) parts.push(`${below1000(lakh)} Lakh`);
  if (thousand) parts.push(`${below1000(thousand)} Thousand`);
  if (n) parts.push(below1000(n));
  const words = parts.join(" ") || "Zero";
  return `Rupees ${words}${paise ? ` and ${below1000(paise)} Paise` : ""} Only`;
}

export function shell(title: string, body: string, opts: { draft?: boolean } = {}): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Noto+Sans:wght@400;600&family=Noto+Sans+Devanagari&family=Noto+Sans+Oriya&family=Noto+Sans+Bengali&display=swap" rel="stylesheet">
<style>
  @page { size: A4; margin: 16mm; }
  * { box-sizing: border-box; }
  body { font-family: "Noto Sans", "Noto Sans Devanagari", "Noto Sans Oriya", "Noto Sans Bengali", system-ui, sans-serif; color: #1a1a1a; font-size: 12.5px; line-height: 1.5; max-width: 820px; margin: 24px auto; padding: 0 16px; }
  h1 { font-size: 20px; margin: 0 0 4px; } h2 { font-size: 14px; margin: 22px 0 6px; border-bottom: 1px solid #ccc; padding-bottom: 3px; }
  table { width: 100%; border-collapse: collapse; margin: 8px 0; } th, td { border: 1px solid #bbb; padding: 5px 7px; text-align: left; vertical-align: top; }
  th { background: #f3f1ec; font-weight: 600; } td.n, th.n { text-align: right; white-space: nowrap; }
  .head { display: flex; justify-content: space-between; gap: 24px; border-bottom: 2px solid #1a1a1a; padding-bottom: 10px; margin-bottom: 14px; }
  .muted { color: #555; } .small { font-size: 11px; } .box { border: 1px solid #bbb; padding: 8px 10px; margin: 10px 0; }
  .letter p:first-child::first-line { font-weight: 600; font-size: 15px; }
  .tight { font-size: 11px; } .tight td, .tight th { white-space: nowrap; padding: 4px 5px; }
  .terms { border-left: 3px solid #b5481c; background: #fbf4ef; padding: 8px 12px; margin: 14px 0; }
  .sign { margin-top: 40px; } .letter p { margin: 0 0 10px; white-space: pre-wrap; }
  .draft { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 120px; color: rgba(181,72,28,.10); transform: rotate(-30deg); pointer-events: none; font-weight: 600; }
  .noprint { margin: 0 0 16px; } @media print { .noprint { display: none; } body { margin: 0; } }
</style></head><body><main>
${opts.draft ? '<div class="draft">DRAFT</div>' : ""}
<p class="noprint small muted">Use your browser's Print command to save this as a PDF.</p>
${body}
</main></body></html>`;
}

type Biz = { name: string; owner_name?: string | null; address?: string | null; city?: string | null; state?: string | null; gstin?: string | null; udyam_no?: string | null; category?: string | null; phone?: string | null; email?: string | null; upi_id?: string | null };
type Buyer = { name: string; contact_name?: string | null; address?: string | null; gstin?: string | null; phone?: string | null; email?: string | null };
type Inv = Partial<Parameters<typeof supplyStatus>[0]> & { number: string; invoice_date: string; acceptance_date: string; due_date: string; agreed_due_date?: string | null; items: { description: string; qty: number; unit: string; rate: number; amount: number }[]; subtotal: number; gst_rate: number; gst_amount: number; total: number; doc_type?: string };

function letterhead(b: Biz): string {
  return `<div><h1>${esc(b.name)}</h1><div class="muted">${esc([b.address, b.city, b.state].filter(Boolean).join(", "))}</div>
<div class="small muted">${b.gstin ? `GSTIN ${esc(b.gstin)} · ` : ""}Udyam ${esc(b.udyam_no ?? "-")}${b.category ? ` (${esc(b.category)} enterprise)` : ""}${b.phone ? ` · ${esc(b.phone)}` : ""}</div></div>`;
}

/** Intra-state (same GSTIN state code) splits into CGST + SGST; otherwise IGST. */
export function gstSplit(supplierGstin: string | null | undefined, buyerGstin: string | null | undefined, gstAmount: number) {
  if (!gstAmount) return [] as { label: string; amount: number }[];
  const same = supplierGstin && buyerGstin && supplierGstin.slice(0, 2) === buyerGstin.slice(0, 2);
  if (!buyerGstin || same) {
    const half = Math.round((gstAmount / 2) * 100) / 100;
    return [{ label: "CGST", amount: half }, { label: "SGST", amount: Math.round((gstAmount - half) * 100) / 100 }];
  }
  return [{ label: "IGST", amount: gstAmount }];
}

export function invoiceHtml(b: Biz, buyer: Buyer, inv: Inv, opts: { payUrl?: string } = {}): string {
  const tax = gstSplit(b.gstin, buyer.gstin, inv.gst_amount);
  const title = inv.doc_type === "bill_of_supply" || !b.gstin ? "Bill of Supply" : "Tax Invoice";
  const rows = inv.items
    .map((it, i) => `<tr><td>${i + 1}</td><td>${esc(it.description)}</td><td class="n">${esc(it.qty)} ${esc(it.unit)}</td><td class="n">${inr(it.rate)}</td><td class="n">${inr(it.amount)}</td></tr>`)
    .join("");
  const taxRows = tax.map((t) => `<tr><td colspan="4" class="n">${t.label} @ ${tax.length === 2 ? inv.gst_rate / 2 : inv.gst_rate}%</td><td class="n">${inr(t.amount)}</td></tr>`).join("");
  const body = `<div class="head">${letterhead(b)}<div style="text-align:right"><h1>${title}</h1><div>No. <b>${esc(inv.number)}</b></div><div>Date ${esc(inv.invoice_date)}</div></div></div>
<div class="box"><b>Billed to</b><br>${esc(buyer.name)}${buyer.address ? `<br>${esc(buyer.address)}` : ""}${buyer.gstin ? `<br>GSTIN ${esc(buyer.gstin)}` : ""}</div>
<table><thead><tr><th>#</th><th>Description</th><th class="n">Qty</th><th class="n">Rate</th><th class="n">Amount</th></tr></thead>
<tbody>${rows}<tr><td colspan="4" class="n">Taxable value</td><td class="n">${inr(inv.subtotal)}</td></tr>${taxRows}
<tr><th colspan="4" class="n">Total</th><th class="n">${inr(inv.total)}</th></tr></tbody></table>
<div class="small">${esc(rupeesInWords(inv.total))}</div>
<div class="terms"><b>Payment terms.</b> ${esc(supplyStatus({ acceptance_date: inv.acceptance_date, status: inv.status ?? "", dispute: inv.dispute ?? null }))}. Recorded due date <b>${esc(inv.due_date)}</b>. For covered supplies, MSMED Act s.15 allows up to 45 days from acceptance or deemed acceptance with written terms, or 15 days without them. Check any timely written objections. Late payment carries compound interest with monthly rests at three times the RBI bank rate (s.16), which is not tax-deductible for the buyer (s.23).${b.upi_id ? ` UPI: ${esc(b.upi_id)}.` : ""}${opts.payUrl ? ` Pay online: ${esc(opts.payUrl)}` : ""}</div>
<div class="sign">For ${esc(b.name)}<br><br><br>Authorised signatory${b.owner_name ? ` (${esc(b.owner_name)})` : ""}</div>`;
  return shell(`${title} ${inv.number}`, body);
}

export function letterHtml(b: Biz, buyer: Buyer, letter: { body: string; status: string; approved_at?: string | null; created_at?: string | null }, today: string): string {
  const approved = letter.status === "approved";
  const date = approved && letter.approved_at ? indiaDate(letter.approved_at) : today;
  const paras = letter.body
    .split(/\n{2,}/)
    .map((p) => `<p>${esc(p.trim())}</p>`)
    .join("");
  // Drafted letters usually carry their own heading, date and address block; then print the body as written.
  const selfContained = letter.body.trimStart().startsWith(b.name);
  const header = selfContained
    ? ""
    : `<div class="head">${letterhead(b)}<div style="text-align:right">Date ${esc(date)}</div></div>
<div class="box">To<br><b>${esc(buyer.name)}</b>${buyer.contact_name ? `<br>Attn: ${esc(buyer.contact_name)}` : ""}${buyer.address ? `<br>${esc(buyer.address)}` : ""}</div>`;
  const body = `${header}
<div class="letter">${paras}</div>
${approved ? "" : '<p class="small muted">Draft. Not sent. The owner must approve it in Bakaya first.</p>'}`;
  return shell(`Demand letter to ${buyer.name}`, body, { draft: !approved });
}

type OdrApp = {
  prepared_on: string;
  portal: string;
  eligible: boolean;
  blockers: string[];
  disclaimer: string;
  application: {
    a_seller: Record<string, unknown>;
    b_buyers: Record<string, unknown>[];
    c_undertaking_buyer_details: string;
    owner_review: string[];
    d_brief_facts: string[];
    d_supporting_documents: { document: string; status: string }[];
    e_payments_received: { invoice_no: string; date: string; amount: number; mode: string }[];
    f_amount_due: { invoices: { invoice_no: string; invoice_date: string; supply_status: string; due_date: string; invoice_amount: number; amount_received: number; credited: number; due_amount: number; due_interest: number; total_claim: number }[]; totals: { invoice_amount: number; amount_received: number; credited: number; due_amount: number; due_interest: number; total_claim: number } };
    g_signature_and_id: { signatory: string | null; id_proof: string; place: string | null; date: string };
    h_representative: { needs: string[] };
    no_other_proceedings_undertaking: string;
  };
  timeline: { pre_msefc: { steps: { step: string; by: string; extendable_to?: string }[]; advice: string } };
};

const kv = (o: Record<string, unknown>, skip: string[] = []) =>
  `<table>${Object.entries(o)
    .filter(([k, v]) => !skip.includes(k) && v !== null && v !== undefined && v !== "")
    .map(([k, v]) => `<tr><th style="width:32%">${esc(k.replaceAll("_", " "))}</th><td>${esc(v)}</td></tr>`)
    .join("")}</table>`;

export function odrHtml(app: OdrApp): string {
  const a = app.application;
  const f = a.f_amount_due;
  const applied = (row: { amount_received: number; credited: number }) =>
    inr(row.amount_received) + (row.credited ? `<br>${inr(row.credited)} credited` : "");
  const body = `<h1>MSME ODR application: delayed payment</h1>
<div class="muted">Prepared ${esc(app.prepared_on)} for filing at ${esc(app.portal)}. Laid out as items a–h of the ODR Scheme Guidelines §12.1.4.</div>
${app.blockers.length ? `<div class="terms"><b>Before filing:</b> ${app.blockers.map(esc).join("; ")}</div>` : ""}
<h2>a. Seller (MSE)</h2>${kv(a.a_seller, ["note"])}
<h2>b. Buyer</h2>${a.b_buyers.map((x) => kv(x)).join("")}
<h2>Owner review before filing</h2>${a.owner_review.map((field) => `<div class="box">${esc(field)}<br><br></div>`).join("")}
<h2>c. Undertaking on buyer details</h2><p>${esc(a.c_undertaking_buyer_details)}</p>
<h2>d. Brief facts</h2><ol>${a.d_brief_facts.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>
<table><thead><tr><th>Supporting document</th><th>Status</th></tr></thead><tbody>${a.d_supporting_documents.map((d) => `<tr><td>${esc(d.document)}</td><td>${esc(d.status)}</td></tr>`).join("")}</tbody></table>
<h2>e. Payments received</h2>${
    a.e_payments_received.length
      ? `<table><thead><tr><th>Invoice</th><th>Date</th><th>Mode</th><th class="n">Amount</th></tr></thead><tbody>${a.e_payments_received.map((p) => `<tr><td>${esc(p.invoice_no)}</td><td>${p.mode === "imported" ? "Confirm receipt date" : esc(p.date)}</td><td>${esc(p.mode)}</td><td class="n">${inr(p.amount)}</td></tr>`).join("")}</tbody></table>`
      : "<p>None recorded.</p>"
  }
<h2>f. Amount due</h2>
<table class="tight"><thead><tr><th>Invoice</th><th>Date</th><th>Supply record</th><th>Due</th><th class="n">Amount</th><th class="n">Applied</th><th class="n">Principal due</th><th class="n">Interest (s.16)</th><th class="n">Claim</th></tr></thead><tbody>
${f.invoices.map((d) => `<tr><td>${esc(d.invoice_no)}</td><td>${esc(d.invoice_date)}</td><td style="white-space:normal">${esc(d.supply_status)}</td><td>${esc(d.due_date)}</td><td class="n">${inr(d.invoice_amount)}</td><td class="n">${applied(d)}</td><td class="n">${inr(d.due_amount)}</td><td class="n">${inr(d.due_interest)}</td><td class="n">${inr(d.total_claim)}</td></tr>`).join("")}
<tr><th colspan="4">Total</th><th class="n">${inr(f.totals.invoice_amount)}</th><th class="n">${applied(f.totals)}</th><th class="n">${inr(f.totals.due_amount)}</th><th class="n">${inr(f.totals.due_interest)}</th><th class="n">${inr(f.totals.total_claim)}</th></tr></tbody></table>
<div class="small">${esc(rupeesInWords(f.totals.total_claim))}, with further interest until payment.</div>
<h2>g. Signature and identity</h2>${kv(a.g_signature_and_id)}
<h2>h. Authorised representative</h2><p>If applicable, check and attach the representative’s ${esc(a.h_representative.needs.join(", "))}.</p>
<h2>Undertaking on other proceedings</h2><p>${esc(a.no_other_proceedings_undertaking)}</p>
<h2>Expected timeline (pre-MSEFC)</h2><table><tbody>${app.timeline.pre_msefc.steps.map((s) => `<tr><td>${esc(s.step)}</td><td>${esc(s.by)}${s.extendable_to ? ` (up to ${esc(s.extendable_to)})` : ""}</td></tr>`).join("")}</tbody></table>
<p class="small muted">${esc(app.timeline.pre_msefc.advice)} ${esc(app.disclaimer)}</p>
<div class="sign">${esc(a.g_signature_and_id.signatory ?? "")}<br>${esc(a.g_signature_and_id.place ?? "")}, ${esc(a.g_signature_and_id.date)}</div>`;
  return shell("MSME ODR application", body);
}
