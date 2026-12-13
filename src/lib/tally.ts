import { splitPayments, type Payment } from "./legal";

export type TallyInvoice = {
  number: string;
  invoice_date: string;
  buyer_name: string;
  buyer_gstin: string | null;
  subtotal: number;
  gst_amount: number;
  total: number;
  payments: Payment[];
  doc_type?: string;
};

function xml(text: string) {
  return text
    .replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

const paise = (rupees: number) => Math.round(rupees * 100);
type Entry = [ledger: string, amount: number];

function voucher(type: "Sales" | "Receipt", date: string, number: string, inv: TallyInvoice, entries: Entry[]) {
  const lines = entries.map(([ledger, amount]) => `<ALLLEDGERENTRIES.LIST>
<LEDGERNAME>${xml(ledger)}</LEDGERNAME><ISDEEMEDPOSITIVE>${amount < 0 || Object.is(amount, -0) ? "Yes" : "No"}</ISDEEMEDPOSITIVE>
<AMOUNT>${(amount / 100).toFixed(2)}</AMOUNT>
</ALLLEDGERENTRIES.LIST>`);
  return `<TALLYMESSAGE xmlns:UDF="TallyUDF"><VOUCHER VCHTYPE="${type}" ACTION="Create">
<DATE>${xml(date.replaceAll("-", ""))}</DATE><VOUCHERTYPENAME>${type}</VOUCHERTYPENAME>
<VOUCHERNUMBER>${xml(number)}</VOUCHERNUMBER><PARTYLEDGERNAME>${xml(inv.buyer_name)}</PARTYLEDGERNAME>
<PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW>
<NARRATION>${type === "Sales" ? "Invoice" : "Payment for invoice"} ${xml(inv.number)}</NARRATION>
${lines.join("\n")}
</VOUCHER></TALLYMESSAGE>`;
}

function sale(gstin: string | null, inv: TallyInvoice) {
  const entries: Entry[] = [[inv.buyer_name, -paise(inv.total)], ["Sales", paise(inv.subtotal)]];
  const tax = paise(inv.gst_amount);
  if (tax) {
    const state = gstin?.match(/^\d{2}/)?.[0];
    if (state && state === inv.buyer_gstin?.slice(0, 2)) {
      const half = Math.round(tax / 2);
      entries.push(["Output CGST", half], ["Output SGST", half]);
    } else {
      entries.push(["Output IGST", tax]);
    }
  }
  // Equal tax halves can introduce a paisa. Keep the party's invoice total exact.
  const difference = entries.reduce((sum, [, amount]) => sum + amount, 0);
  if (difference) entries.push(["Round Off", -difference]);
  return voucher("Sales", inv.invoice_date, inv.number, inv, entries);
}

export function tallyXml(business: { name: string; gstin: string | null }, invoices: TallyInvoice[], from: string, to: string) {
  const inRange = (date: string) => from <= date && date <= to;
  const sales: string[] = [];
  const receipts: string[] = [];
  for (const inv of invoices) {
    // A retention release invoice is the same sale split in two, not a new one.
    if (inRange(inv.invoice_date) && inv.doc_type !== "retention") sales.push(sale(business.gstin, inv));
    inv.payments.forEach((payment, index) => {
      if (!inRange(payment.date) || payment.method === "imported") return;
      const amount = paise(splitPayments([payment]).cash);
      if (amount <= 0) return;
      receipts.push(voucher("Receipt", payment.date, `RCPT/${inv.number}/${index + 1}`, inv, [
        ["Bank Account", -amount], [inv.buyer_name, amount],
      ]));
    });
  }
  return `<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA>
<REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME><STATICVARIABLES><SVCURRENTCOMPANY>${xml(business.name)}</SVCURRENTCOMPANY></STATICVARIABLES></REQUESTDESC>
<REQUESTDATA>
${[...sales, ...receipts].join("\n")}
</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>`;
}
