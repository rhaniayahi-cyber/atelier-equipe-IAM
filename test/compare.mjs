// Node 24 checks the comparison of two companies (frontend/analysis/comparison.ts and radar.ts) on the real
// portfolio and on the fictional companies.
import assert from "node:assert/strict"
import { compareSides, largestGaps, pairOf, summary } from "../frontend/analysis/comparison.ts"
import { outline, radarSvg } from "../frontend/analysis/radar.ts"
import { pillarSheets } from "../frontend/analysis/sheet.ts"
import { loadDigitalLens } from "../frontend/shared/api.ts"

globalThis.document = { baseURI: process.argv[2] + "index.html#compare" }

const side = (lens, id, score = lens.getCurrentScore(id)) => ({
  id, name: lens.getCompany(id).name, simulated: lens.hasSimulatedData(id), score,
  sheets: pillarSheets(score, lens.getIndicators(id), lens.getEvidence(id)),
})
const lens = await loadDigitalLens("portfolio")
const gaps = ({ rows }, key) => Object.fromEntries(rows.map(row => [row.pillar, row[key]]))

// Schneider against Quanta: 22 points, 12 of them in digital maturity.
const [su, pwr] = [side(lens, "SU.PA"), side(lens, "PWR")]
const main = compareSides(su, pwr)
assert.equal(main.totalGap, 22)
assert.deepEqual(gaps(main, "pointsGap"),
  { thematicExposure: 0, digitalMaturity: 12, innovation: 0, financialStrength: 6, resilience: 4 })
assert.deepEqual(gaps(main, "starsGap"),
  { thematicExposure: 0, digitalMaturity: 4, innovation: 0, financialStrength: 2, resilience: 1 })
assert.deepEqual(main.rows.map(row => [row.a.answers, row.a.questions]), [[0, 0], [4, 5], [4, 5], [0, 0], [5, 5]])
assert.equal(summary(su, pwr, main),
  "The largest gap is in Digital maturity: Schneider Electric S.E. leads by 4 stars (12 points).")

// The other way round, every gap changes its sign and the leader stays the same.
const reversed = compareSides(pwr, su)
assert.equal(reversed.totalGap, -22)
assert.equal(gaps(reversed, "pointsGap").digitalMaturity, -12)
assert.equal(summary(pwr, su, reversed), summary(su, pwr, main))

// For any pair, the gaps of the pillars add up to the gap of the scores.
for (const { issuerId } of lens.getCompanies()) {
  const { rows, totalGap } = compareSides(su, side(lens, issuerId))
  assert.ok(Math.abs(rows.reduce((sum, row) => sum + row.pointsGap, 0) - totalGap) < 1e-9, issuerId)
}
assert.equal(summary(su, su, compareSides(su, su)), "Both companies have the same stars on all five pillars.")

// Missing evidence is never a 0: no stars, no points, no gap, no total, no mark on the radar.
const demo = await loadDigitalLens("demo")
const [a, b, d] = ["DEMO_A", "DEMO_B", "DEMO_D"].map(id => side(demo, id))
const suspended = compareSides(a, d)
const finance = suspended.rows.find(row => row.pillar === "financialStrength")
assert.deepEqual([finance.b.stars, finance.b.points, finance.starsGap, finance.pointsGap, suspended.totalGap], [null, null, null, null, null])
assert.ok(!largestGaps(suspended.rows).includes(finance))
assert.ok(summary(a, d, suspended).endsWith(`Not compared, missing evidence: Financial strength (${d.name}).`))
const open = outline([5, 3, 4, null, 3])
assert.equal(open.complete, false)
assert.equal(open.points[3], null)
assert.equal(open.line.match(/M/g).length, 3, "three segments: none touches the missing pillar")
assert.ok(outline([5, 5, 5, 5, 4]).line.endsWith("Z"))
const svg = radarSvg(suspended.rows, [a.name, d.name])
assert.match(svg, /4 vs missing/)
assert.equal(svg.match(/class="radar-area"/g).length, 1, "the open outline is not filled")
assert.equal(svg.match(/class="radar-dot"/g).length, 9)

// Same score, different profiles: the pillars tied for the largest gap are all named.
const tied = compareSides(a, b)
assert.equal(tied.totalGap, 0)
assert.equal(largestGaps(tied.rows).length, 1)
assert.equal(largestGaps(tied.rows)[0].pillar, "thematicExposure")
const twins = [{ ...tied.rows[0], name: "X", starsGap: 1, pointsGap: 3 }, { ...tied.rows[0], name: "Y", starsGap: -1, pointsGap: -3 }]
assert.equal(summary(a, b, { rows: twins, totalGap: 0 }),
  `The largest gaps, 3 points each, are in X (${a.name} leads) and Y (${b.name} leads).`)

// Companies shown by default.
const known = ["A", "PWR", "SU.PA"]
assert.deepEqual(pairOf([], known), ["SU.PA", "PWR"])
assert.deepEqual(pairOf(["SU.PA"], known), ["SU.PA", "PWR"])
assert.deepEqual(pairOf(["PWR"], known), ["PWR", "SU.PA"])
assert.deepEqual(pairOf(["A", "PWR"], known), ["A", "PWR"])
