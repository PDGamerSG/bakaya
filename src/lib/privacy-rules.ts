/**
 * What an erasure request removes and what it keeps. Contact details used for
 * reminders and calls go; the business name, GSTIN, invoices, payments and the
 * records needed to establish or defend a legal claim stay, which data
 * protection law allows. Pure so it can be tested.
 */
export const ERASED_FIELDS = ["contact_name", "phone", "email", "address", "portal_token", "whatsapp_opt_in_at", "whatsapp_opt_in_source"] as const;
export const KEPT = [
  "Business name and GSTIN (on the invoices)",
  "Invoices, payments, credit notes and disputes",
  "Messages and call records already sent, as evidence for a legal claim",
  "The tamper-evident audit log",
];

export function erasurePlan(buyer: Record<string, unknown>) {
  const removed = ERASED_FIELDS.filter((f) => buyer[f] !== null && buyer[f] !== undefined && buyer[f] !== "");
  return { removed, kept: KEPT, stops: ["Automated reminders", "AI calls", "WhatsApp messages"] };
}

/** The buyer's copy of what the supplier's Bakaya holds about them. */
export function dataExport(input: {
  supplier: string;
  buyer: Record<string, unknown>;
  invoices: { number: string; invoice_date: string; due_date: string; total: number; status: string }[];
  messages: { channel: string; direction: string; body: string; created_at: string }[];
  calls: { created_at: string; status: string; turns: unknown }[];
}) {
  const b = input.buyer;
  return {
    controller: `${input.supplier} (the supplier), using Bakaya`,
    purpose: "Invoicing and collecting payment for goods or services you bought from the supplier, and preparing legal claims for late payment under the MSMED Act, 2006.",
    you: { name: b.name, contact_name: b.contact_name ?? null, phone: b.phone ?? null, email: b.email ?? null, address: b.address ?? null, gstin: b.gstin ?? null, language: b.language ?? null, whatsapp_opt_in_at: b.whatsapp_opt_in_at ?? null },
    invoices: input.invoices,
    messages: input.messages,
    calls: input.calls,
    your_choices: ["Reply STOP to any message to stop reminders", "Ask for erasure of your contact details from this page"],
    generated_at: new Date().toISOString(),
  };
}
