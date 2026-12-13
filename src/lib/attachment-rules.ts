/** Proof-of-delivery files: allowed kinds, size and type checked from the bytes, not the name. */
export const MAX_ATTACHMENT_BYTES = 1024 * 1024;
export const ATTACHMENT_KINDS = ["delivery_challan", "eway_bill", "transport_receipt", "acceptance", "other"] as const;
export type AttachmentKind = (typeof ATTACHMENT_KINDS)[number];

export function sniffMime(bytes: Uint8Array): "image/jpeg" | "image/png" | "application/pdf" | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => bytes[i] === b)) return "image/png";
  if (bytes.length >= 5 && String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-") return "application/pdf";
  return null;
}

export const KIND_LABEL: Record<AttachmentKind, string> = {
  delivery_challan: "Signed delivery challan",
  eway_bill: "E-way bill",
  transport_receipt: "Transporter receipt (LR)",
  acceptance: "Buyer's written acceptance",
  other: "Other supporting document",
};
