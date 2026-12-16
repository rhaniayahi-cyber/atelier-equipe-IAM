// Node 24 checks the shared display formats (frontend/shared/display.ts and the AI cells of shared/ai.ts)
// and how the Dashboard uses them, on the files served by the API.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import {
  aiFactorText, aiFactorTitle, aiMissingReason, aiScoreText, aiScoreTitle, expectedReturnText, expectedReturnTitle,
} from "../frontend/shared/ai.ts"
import { coverageText, EXPECTED_PROOFS, fundPct, fundPts, wholeScore } from "../frontend/shared/display.ts"
import { loadAi, loadDigitalLens } from "../frontend/shared/api.ts"
import { buildPositionRows, quadrantTable, summarize } from "../frontend/dashboard/metrics.ts"

const base = process.argv[2]
globalThis.document = { baseURI: base + "index.html#dashboard" }
const text = html => html.replace(/<[^>]+>/g, "")

// 1. Coverage: proofs found / proofs expected, percentage rounded to a whole number.
assert.equal(EXPECTED_PROOFS, 18)
assert.equal(coverageText(83.33), "15/18 (83%)")
assert.equal(coverageText(88.89), "16/18 (89%)")
assert.equal(coverageText(100), "18/18 (100%)")
assert.equal(coverageText(0), "0/18 (0%)")
assert.equal(coverageText(null), "—")

// 2. Percentages of the fund: always 2 decimals, the same everywhere.
assert.equal(fundPct(0.4), "0.40%")
assert.equal(fundPct(0.2083), "0.21%")
assert.equal(fundPct(45), "45.00%")
assert.equal(fundPct(99.6), "99.60%")
assert.equal(fundPct(1234.5), "1,234.50%")
assert.equal(fundPct(0.4, true), "+0.40%")
assert.equal(fundPct(null), "—")
assert.equal(fundPts(-44.386), "-44.39 pts")
assert.equal(fundPts(2), "+2.00 pts")
assert.equal(wholeScore(76.97), "77")
assert.equal(wholeScore(1.3875), "1")

// 3. AI cells on the real profiles: whole numbers, "partial n/3", and the tooltip says where the value comes from.
const ai = await loadAi()
const su = ai.getAiProfile("SU.PA"), pwr = ai.getAiProfile("PWR")
assert.equal(text(aiScoreText(su)), "77/100")
assert.equal(text(aiScoreText(pwr)), "1/100 · partial 2/3")
assert.equal(aiScoreTitle(su), "Analyst (annual report)")
assert.equal(expectedReturnTitle(su).includes("premium"), true)

// A missing value shows "—" and its tooltip gives the justification of the AI profile, never 0.
const gap = { ...su, aiScore: null, aiScoreOrigin: null, aiFactor: null, aiFactorOrigin: null, expectedReturnPct: null,
  expectedReturnOrigin: null, aiScoreJustification: "Adoption 1/4 Digital answers; fewer than 2 components." }
for (const [cell, title] of [[aiScoreText, aiScoreTitle], [aiFactorText, aiFactorTitle], [expectedReturnText, expectedReturnTitle]]) {
  assert.equal(cell(gap), "—")
  assert.equal(title(gap), "Adoption 1/4 Digital answers; fewer than 2 components.")
  assert.equal(cell(null), "—")
  assert.equal(title(null), "No AI profile for this company.")
}
assert.equal(aiMissingReason({ ...gap, aiScoreJustification: "  " }), "No AI profile for this company.")
assert.equal(aiFactorTitle(su), "", "a value present needs no reason")

// 4. The AI table shows the fund weight with 2 decimals ("0.40%", never "0.4%").
const portfolio = await loadDigitalLens("portfolio")
const rows = buildPositionRows(portfolio, ai)
for (const cell of quadrantTable(rows).cells) assert.match(fundPct(cell.weightPct), /^\d[\d,]*\.\d{2}%$/)
const summary = summarize(rows)
assert.notEqual(fundPct(summary.realEvidenceWeightPct), fundPct(summary.evaluatedWeightPct), "Portfolio: two values")

// 5. The Dashboard uses these formats and no longer prints fund percentages with quantity(…, "%").
const source = readFileSync(new URL("../frontend/dashboard/dashboard.ts", import.meta.url), "utf8")
assert.ok(!/quantity\([^)]*"%"\)/.test(source), "every % of the fund goes through fundPct")
assert.match(source, /coverageText\(row\.coveragePct\)/)
assert.match(source, /\$\{fundPct\(cell\.weightPct\)\} of the fund/)
for (const name of ["aiScoreTitle", "aiFactorTitle", "expectedReturnTitle"]) assert.ok(source.includes(`${name}(row.ai)`), name)
// Demo: one "Fund covered" value when both are equal; no gap to the target of the pockets.
assert.match(source, /if \(real === all\) return/)
assert.match(source, /const gap = demo \? "" :/)

console.log("formats: coverage 15/18 (83%), fund 0.40%, AI score 77/100 and 1/100 · partial 2/3")
