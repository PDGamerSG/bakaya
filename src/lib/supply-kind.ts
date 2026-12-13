/**
 * What was supplied: goods, services, or a works contract. Several High Courts
 * have held that composite works contracts (for example turnkey EPC jobs) fall
 * outside the MSE Facilitation Council's s.18 jurisdiction, while others are
 * reported to take the opposite view. Bakaya flags such invoices for the owner
 * and their CA; it does not block the claim.
 */
export const SUPPLY_KINDS = ["goods", "services", "works_contract"] as const;
export type SupplyKind = (typeof SUPPLY_KINDS)[number];

export const SUPPLY_LABEL: Record<SupplyKind, string> = {
  goods: "Goods",
  services: "Services",
  works_contract: "Works contract",
};

export const WORKS_NOTE =
  "Some High Courts, including Orissa (IOCL v. Adarsh Nobel Corporation, 2025, as reported), have held that a composite works contract is outside the council's s.18 jurisdiction; other courts are reported to differ. Ask your CA before filing. Retention tracking and reminders still run.";

export function worksCheck(invoices: { number: string; supply_kind?: string | null }[]) {
  const works = invoices.filter((i) => i.supply_kind === "works_contract").map((i) => i.number);
  return {
    id: "supply_kind",
    label: "Supply of goods or services, not a works contract",
    pass: works.length ? null : true,
    detail: works.length ? `${works.join(", ")} marked as a works contract. ${WORKS_NOTE}` : "No invoice is marked as a works contract",
  };
}
