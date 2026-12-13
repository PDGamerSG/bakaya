/**
 * Income-tax Act 2025 as amended by Finance Act 2026, ss.1(3), 3, 37, 58:
 * https://www.incometaxindia.gov.in/documents/20117/43006/Income-tax-Act-2025_2026_2026-08-25_10-41-45_a1d3cd_en.pdf/b6240d88-c54c-d2b6-04ee-5703d0bcde4f#page=55
 * s.37(1), (2)(g): "only in the tax year in which such sums are actually paid"
 * for otherwise deductible business expenses beyond MSMED s.15. Subsection
 * (3) excludes clause (g) from return-date relief. No turnover test in s.37.
 * s.58(1)–(4): turnover can affect presumptive taxation. No separate deduction
 * against income computed under that provision.
 * s.536(2)(c): "any tax year beginning before the 1st April, 2026".
 * https://www.incometaxindia.gov.in/documents/d/guest/notification-no-149-2026-pdf
 * CBDT Circular 1/2024 §21 on 1961 s.43B(h): "only on actual payment",
 * from "assessment year 2024-25" (FY 2023–24). No return-date relief.
 * https://www.incometaxindia.gov.in/documents/20117/6507196/Circular-1-2024.pdf/a88097f3-169d-65fa-2232-0e8d47076331?t=1762868793763&version=1.0#page=68
 */
export const FIRST_MSE_DEDUCTION_YEAR = "2023-04-01";

export function taxReference(taxYearDate: string) {
  return taxYearDate >= "2026-04-01"
    ? "Income-tax Act, 2025, s.37(2)(g) read with s.37(1) and (3)"
    : "Income-tax Act, 1961, s.43B(h)";
}

export function deductionNote(taxYearDate: string) {
  if (taxYearDate < FIRST_MSE_DEDUCTION_YEAR) return "This year predates the micro and small enterprise payment rule in s.43B(h).";
  return `For payments to micro or small enterprises beyond the s.15 deadline, any otherwise allowable business deduction for the unpaid amount is deferred to the year of actual payment (${taxReference(taxYearDate)}).`;
}

// MSMED Act s.23: interest "shall not ... be allowed as deduction".
// https://dcmsme.gov.in/MSMED2006.pdf
export const INTEREST_TAX_NOTE = "MSMED Act s.23 bars a deduction for statutory interest.";
export const RATE_NOTE = "This estimate uses one configured Bank Rate for the whole period. Historical rate changes are not applied.";
