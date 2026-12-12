/**
 * CBDT editions as amended by Finance Act 2026:
 * https://www.incometaxindia.gov.in/income-tax-act-2025
 * ss.1(3), 3, 536(2)(c): "any tax year beginning before the 1st April, 2026"
 * stays under the previous Act. Use the year being assessed, not the filing date.
 * s.37(1): "otherwise allowable as a deduction" and "only in the tax year in
 * which such sums are actually paid" irrespective of "method of accounting
 * regularly followed". (2)(g): "to a micro or small enterprise beyond the
 * time limit specified in section 15". (3) excludes "the sum referred to in
 * clause (g)" from return-date relief. No turnover test in s.37 itself.
 * s.58(2)–(4): presumptive computation depends on e.g. "total turnover or
 * gross receipts"; no separate purchase deduction against that income.
 * https://www.incometaxindia.gov.in/income-tax-act
 * 1961 s.43B(h): "of that previous year in which such sum is actually paid
 * by him"; proviso: "except the provisions of clause (h)".
 */
export function taxReference(taxYearDate: string) {
  return taxYearDate >= "2026-04-01"
    ? "Income-tax Act, 2025, s.37(2)(g) read with s.37(1) and (3)"
    : "Income-tax Act, 1961, s.43B(h)";
}

export function deductionNote(taxYearDate: string) {
  return `For payments to micro or small enterprises beyond the s.15 deadline, any otherwise allowable business deduction for the unpaid amount is deferred to the year of actual payment (${taxReference(taxYearDate)}).`;
}

// MSMED Act s.23: interest "shall not ... be allowed as deduction".
// https://dcmsme.gov.in/MSMED2006.pdf
export const INTEREST_TAX_NOTE = "MSMED Act s.23 bars a deduction for statutory interest.";
export const RATE_NOTE = "This estimate uses one configured Bank Rate for the whole period. Historical rate changes are not applied.";
