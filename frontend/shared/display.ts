// Shared display formats of DigitalLens (pure functions, no dependency). The pages call them so the same
// value always looks the same: coverage, percentages of the fund and scores out of 100.

// Proofs expected per company by the scoring engine: 3 data proofs + 15 checklist questions.
// Mirror of EXPECTED_PROOFS in backend/scoring.py (test_dashboard.py checks that both stay equal).
export const EXPECTED_PROOFS = 18

const fundFormat = new Intl.NumberFormat("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// "15/18 (83%)": proofs found out of the proofs expected, with the percentage rounded to a whole number.
// coveragePct comes from the scoring engine (found ÷ expected); the count is read back from it, never guessed.
export function coverageText(coveragePct: number | null, expected = EXPECTED_PROOFS) {
  if (coveragePct === null || !Number.isFinite(coveragePct)) return "—"
  return `${Math.round((coveragePct * expected) / 100)}/${expected} (${Math.round(coveragePct)}%)`
}

// Percentage of the fund, always with 2 decimals: "0.40%", "45.00%", "−44.39 pts" with signed = true.
export function fundPct(value: number | null, signed = false) {
  if (value === null || !Number.isFinite(value)) return "—"
  const rounded = Math.round(value * 100) / 100
  return `${signed && rounded > 0 ? "+" : ""}${fundFormat.format(rounded)}%`
}

// Points of the fund (gap between a weight and its target), with 2 decimals and a sign.
export function fundPts(value: number | null) {
  if (value === null || !Number.isFinite(value)) return "—"
  const rounded = Math.round(value * 100) / 100
  return `${rounded > 0 ? "+" : ""}${fundFormat.format(rounded)} pts`
}

// Score out of 100, rounded to a whole number: "77" (the page adds "/100").
export const wholeScore = (value: number) => String(Math.round(value))
