/**
 * Bulk import of existing receivables from a spreadsheet or Tally export.
 * Pure: CSV parsing, header aliases, Indian date and amount formats, and
 * per-row validation. lib/importer.ts writes the rows.
 */
import { isValidGstin } from "./legal";

/** RFC 4180 CSV: quoted fields, doubled quotes, CRLF or LF. */
export function parseCsv(text: string, sourceLines?: number[]): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let line = 1;
  let rowStart = 1;
  const finishRow = () => {
    row.push(field);
    if (row.some((f) => f.trim() !== "")) {
      rows.push(row);
      sourceLines?.push(rowStart);
    }
    row = [];
    field = "";
  };
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === "\r" || (c === "\n" && src[i - 1] !== "\r")) line++;
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && field === "") quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      finishRow();
      rowStart = line;
    } else field += c;
  }
  finishRow();
  return rows;
}

const ALIASES: Record<string, string[]> = {
  number: ["invoice_number", "invoice no", "invoice_no", "bill no", "voucher no", "number", "inv no"],
  buyer: ["buyer", "buyer_name", "customer", "party", "party name", "party_name", "customer name"],
  phone: ["phone", "mobile", "buyer_phone", "whatsapp", "contact"],
  gstin: ["gstin", "gst", "gstin/uin", "buyer_gstin", "gst no"],
  language: ["language", "lang"],
  invoice_date: ["invoice_date", "date", "bill date", "voucher date", "inv date"],
  acceptance_date: ["acceptance_date", "delivery_date", "delivery date", "received on"],
  due_date: ["agreed_due_date", "due_date", "due date"],
  credit_days: ["credit_days", "credit days", "credit period"],
  taxable: ["taxable", "taxable value", "amount", "subtotal", "value"],
  total: ["total", "invoice value", "gross", "bill amount", "invoice_total"],
  gst_rate: ["gst_rate", "gst %", "gst rate", "tax rate"],
  description: ["description", "item", "items", "particulars"],
  paid: ["amount_paid", "paid", "received", "received amount"],
};

export function mapHeader(header: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  header.forEach((h, i) => {
    const k = h.trim().toLowerCase().replace(/\s+/g, " ");
    for (const [field, names] of Object.entries(ALIASES)) if (!(field in out) && names.includes(k)) out[field] = i;
  });
  return out;
}

/** YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY or DD.MM.YYYY (Indian day-first). */
export function parseDate(s: string | undefined): string | null {
  const t = (s ?? "").trim();
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  let y: number, mo: number, d: number;
  if (m) [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  else if ((m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/))) [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  else return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

/** "₹1,23,456.50", "123456", "1,23,456/-" → 123456.5 */
export function parseAmount(s: string | undefined): number | null {
  const t = (s ?? "").replace(/[₹,\s]|Rs\.?|INR|\/-/gi, "");
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}

const LANG: Record<string, string> = { hindi: "hi-IN", hi: "hi-IN", "hi-in": "hi-IN", odia: "od-IN", oriya: "od-IN", od: "od-IN", or: "od-IN", "od-in": "od-IN", bengali: "bn-IN", bangla: "bn-IN", bn: "bn-IN", "bn-in": "bn-IN", english: "en-IN", en: "en-IN", "en-in": "en-IN" };

export type ImportRow = {
  line: number;
  number: string | null;
  buyer: string;
  phone: string | null;
  gstin: string | null;
  language: string | null;
  invoice_date: string;
  acceptance_date: string;
  agreed_due_date: string | null;
  taxable: number;
  gst_rate: number;
  description: string;
  paid: number;
};

export type RowError = { line: number; errors: string[] };

const GST_RATES = [0, 5, 12, 18, 28];

export function validateRows(rows: string[][], today: string): { rows: ImportRow[]; errors: RowError[]; columns: string[] } {
  if (rows.length < 2) return { rows: [], errors: [{ line: 1, errors: ["Need a header row and at least one invoice"] }], columns: [] };
  const col = mapHeader(rows[0]);
  const missing = ["buyer", "invoice_date"].filter((f) => !(f in col));
  if (!("taxable" in col) && !("total" in col)) missing.push("amount or total");
  if (missing.length) return { rows: [], errors: [{ line: 1, errors: [`Missing column(s): ${missing.join(", ")}`] }], columns: Object.keys(col) };
  const out: ImportRow[] = [];
  const errors: RowError[] = [];
  rows.slice(1).forEach((r, i) => {
    const line = i + 2;
    const get = (f: string) => (f in col ? (r[col[f]] ?? "").trim() : "");
    const errs: string[] = [];
    const buyer = get("buyer");
    if (buyer.length < 2) errs.push("buyer name missing");
    const invoiceDate = parseDate(get("invoice_date"));
    if (!invoiceDate) errs.push(`invoice date "${get("invoice_date")}" not understood (use DD/MM/YYYY)`);
    else if (invoiceDate > today) errs.push("invoice date is in the future");
    const acceptance = get("acceptance_date") ? parseDate(get("acceptance_date")) : invoiceDate;
    if (get("acceptance_date") && !acceptance) errs.push("acceptance date not understood");
    let agreed = get("due_date") ? parseDate(get("due_date")) : null;
    if (get("due_date") && !agreed) errs.push("due date not understood");
    const creditDays = get("credit_days") ? Number(get("credit_days")) : null;
    if (creditDays !== null && (!Number.isInteger(creditDays) || creditDays < 0 || creditDays > 365)) errs.push("credit days must be 0–365");
    if (!agreed && creditDays !== null && acceptance && Number.isInteger(creditDays)) {
      const d = new Date(`${acceptance}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() + creditDays);
      agreed = d.toISOString().slice(0, 10);
    }
    const rawRate = get("gst_rate").replace("%", "");
    const gstRate = rawRate === "" ? 0 : Number(rawRate);
    if (!GST_RATES.includes(gstRate)) errs.push(`GST rate ${rawRate} must be one of 0, 5, 12, 18, 28`);
    let taxable = parseAmount(get("taxable"));
    const total = parseAmount(get("total"));
    if (taxable === null && total !== null && GST_RATES.includes(gstRate)) taxable = Math.round((total / (1 + gstRate / 100)) * 100) / 100;
    if (taxable === null || taxable <= 0) errs.push("amount missing or zero");
    const paid = parseAmount(get("paid")) ?? 0;
    const gstin = get("gstin").toUpperCase() || null;
    if (gstin && !isValidGstin(gstin)) errs.push(`GSTIN ${gstin} is not valid`);
    const langRaw = get("language").toLowerCase();
    const language = langRaw ? (LANG[langRaw] ?? null) : null;
    if (langRaw && !language) errs.push(`language "${get("language")}" not supported (Hindi, Odia, Bengali, English)`);
    if (errs.length) {
      errors.push({ line, errors: errs });
      return;
    }
    const grand = Math.round(taxable! * (1 + gstRate / 100) * 100) / 100;
    if (paid > grand + 0.5) {
      errors.push({ line, errors: ["amount paid is more than the invoice total"] });
      return;
    }
    out.push({
      line,
      number: get("number").slice(0, 40) || null,
      buyer: buyer.slice(0, 200),
      phone: get("phone").slice(0, 30) || null,
      gstin,
      language,
      invoice_date: invoiceDate!,
      acceptance_date: acceptance!,
      agreed_due_date: agreed,
      taxable: taxable!,
      gst_rate: gstRate,
      description: get("description").slice(0, 200) || "As per invoice",
      paid,
    });
  });
  return { rows: out, errors, columns: Object.keys(col) };
}

export const IMPORT_TEMPLATE = [
  "invoice_number,buyer_name,buyer_phone,gstin,language,invoice_date,acceptance_date,credit_days,amount,gst_rate,description,amount_paid",
  "UHW/25-26/210,Shree Ram Textiles,+91 90000 10001,24AAACS1234B1Z6,Hindi,02/11/2026,04/11/2026,30,84000,5,Sambalpuri cotton sarees,0",
  "UHW/25-26/214,Puri Saree Emporium,+91 90000 10003,,Odia,15/11/2026,,,25000,0,Bomkai sarees,10000",
].join("\n");
