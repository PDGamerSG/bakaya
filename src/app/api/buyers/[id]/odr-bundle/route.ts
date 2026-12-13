import { strToU8, zipSync } from "fflate";
import { rateLimit, route } from "@/lib/api";
import { verifyChain, type AuditRow } from "@/lib/audit-chain";
import { q } from "@/lib/db";
import { buildOdrApplication } from "@/lib/odr";
import { checklistText, logCsv, preflight } from "@/lib/odr-bundle-rules";
import { invoiceHtml, letterHtml, odrHtml } from "@/lib/print";
import { businessToday, getBuyer, HttpError, type Invoice } from "@/lib/repo";
import { payLink } from "@/lib/util";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const safe = (s: string) => s.replace(/[^A-Za-z0-9._-]+/g, "-");

/** One ZIP with everything for an MSME ODR filing against this buyer, plus a pre-flight checklist. */
export const GET = route<{ id: string }>(async (req, { biz, params }) => {
  rateLimit(req, "odr-bundle", 10);
  const buyer = await getBuyer(biz.id, params.id);
  if (!buyer) throw new HttpError(404, "Buyer not found");
  const app = await buildOdrApplication(biz, params.id);
  const today = businessToday(biz);
  const dues = app.application.f_amount_due.invoices;
  const numbers = dues.map((d) => d.invoice_no);
  const invoices = await q<Invoice>(`SELECT * FROM invoices WHERE business_id = $1 AND buyer_id = $2 AND number = ANY($3::text[]) ORDER BY invoice_date`, [biz.id, buyer.id, numbers]);
  const ids = invoices.map((i) => i.id);
  const letters = await q<{ invoice_id: string; body: string; status: string; approved_at: string | null; created_at: string }>(
    `SELECT invoice_id, body, status, approved_at, created_at FROM letters WHERE business_id = $1 AND invoice_id = ANY($2::text[]) AND status = 'approved' ORDER BY created_at`,
    [biz.id, ids],
  );
  const messages = await q<{ invoice_id: string; channel: string; direction: string; body: string; created_at: string }>(
    `SELECT invoice_id, channel, direction, body, created_at FROM messages WHERE business_id = $1 AND invoice_id = ANY($2::text[]) ORDER BY created_at`,
    [biz.id, ids],
  );
  const calls = await q<{ invoice_id: string; turns: { role: string; text: string; at?: string }[]; created_at: string }>(
    `SELECT invoice_id, turns, created_at FROM calls WHERE business_id = $1 AND invoice_id = ANY($2::text[]) ORDER BY created_at`,
    [biz.id, ids],
  );
  const proofs = await q<{ invoice_id: string; kind: string; filename: string; mime: string; data: Uint8Array; sha256: string }>(
    `SELECT invoice_id, kind, filename, mime, data, sha256 FROM attachments WHERE business_id = $1 AND invoice_id = ANY($2::text[]) ORDER BY created_at`,
    [biz.id, ids],
  );
  const auditRows = await q<AuditRow>(`SELECT id, business_id, invoice_id, actor, action, detail, at, prev_hash, hash FROM audit_log WHERE business_id = $1 ORDER BY id`, [biz.id]);
  const num = new Map(invoices.map((i) => [i.id, i.number]));

  const files: Record<string, Uint8Array> = {};
  files["01-odr-application.html"] = strToU8(odrHtml(app as unknown as Parameters<typeof odrHtml>[0]));
  for (const inv of invoices) files[`02-invoices/${safe(inv.number)}.html`] = strToU8(invoiceHtml(biz, buyer, inv, { payUrl: payLink(inv.pay_token) }));
  for (const l of letters) files[`03-demand-letters/${safe(num.get(l.invoice_id) ?? l.invoice_id)}.html`] = strToU8(letterHtml(biz, buyer, l, today));
  files["04-interest-working.json"] = strToU8(JSON.stringify({ invoices: dues, totals: app.application.f_amount_due.totals }, null, 2));
  const log = [
    ...messages.map((m) => ({ at: String(m.created_at), invoice: num.get(m.invoice_id) ?? "", channel: m.channel, direction: m.direction, text: m.body })),
    ...calls.flatMap((c) => (c.turns ?? []).map((t) => ({ at: t.at ?? String(c.created_at), invoice: num.get(c.invoice_id) ?? "", channel: "voice_call", direction: t.role === "buyer" ? "in" : "out", text: t.text }))),
  ].sort((a, b) => a.at.localeCompare(b.at));
  files["05-communication-log.csv"] = strToU8(logCsv(log));
  for (const [k, p] of proofs.entries()) {
    const ext = p.mime === "application/pdf" ? "pdf" : p.mime === "image/png" ? "png" : "jpg";
    files[`07-proof-of-delivery/${safe(num.get(p.invoice_id) ?? p.invoice_id)}-${k + 1}-${safe(p.kind)}.${ext}`] = new Uint8Array(p.data);
  }
  const chain = verifyChain(auditRows);
  files["06-audit-log.json"] = strToU8(JSON.stringify({ verification: chain, entries: auditRows.filter((r) => r.invoice_id && ids.includes(r.invoice_id)) }, null, 2));
  const checks = preflight({
    udyam_no: biz.udyam_no ?? null,
    udyam_registered_on: biz.udyam_registered_on ?? null,
    eligible: app.eligible,
    eligibility_flags: app.eligibility.flags ?? [],
    invoices: invoices.map((i) => ({ number: i.number, invoice_date: i.invoice_date, disputed: !!i.dispute, letter_approved: letters.some((l) => l.invoice_id === i.id), proof: proofs.some((p) => p.invoice_id === i.id) })),
    application_invoice_numbers: numbers,
  });
  files["00-README-checklist.txt"] = strToU8(checklistText(`MSME ODR filing bundle: ${biz.name} v ${buyer.name} (prepared ${today})`, checks, Object.keys(files).sort()));

  const zip = zipSync(files, { level: 6 });
  return new Response(new Uint8Array(zip), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="odr-bundle-${safe(buyer.name)}-${today}.zip"`,
      "Cache-Control": "no-store",
    },
  });
});
