// Node 24 checks the sensitivity simulator (frontend/methodology/sensitivity.ts) on the fictional and the real
// companies, and the scales shown on the page against the constants of backend/scoring.py (argv[3]).
import assert from "node:assert/strict"
import { profile } from "../frontend/dashboard/metrics.ts"
import * as scales from "../frontend/methodology/scales.ts"
import {
  compareWeights, presets, profileChanges, scoreWith, starsOf, weightsProblem,
} from "../frontend/methodology/sensitivity.ts"
import { loadDigitalLens, loadReferenceWeights } from "../frontend/shared/api.ts"

globalThis.document = { baseURI: process.argv[2] + "index.html#methodology" }

const reference = await loadReferenceWeights()
const untouched = structuredClone(reference)
const [base, theme, defensive] = presets(reference).map(preset => preset.weights)
const order = ["thematicExposure", "digitalMaturity", "innovation", "financialStrength", "resilience"]
assert.deepEqual([base, theme, defensive].map(w => order.map(p => w[p])),
  [[35, 15, 15, 15, 20], [40, 15, 15, 15, 15], [30, 15, 15, 15, 25]])

const candidatesOf = lens => lens.getCompanies().map(({ issuerId, name }) => ({
  id: issuerId, name, stars: starsOf(lens.getCurrentScore(issuerId)), simulatedData: lens.hasSimulatedData(issuerId),
}))
const demo = candidatesOf(await loadDigitalLens("demo"))
const portfolio = await loadDigitalLens("portfolio")
const fund = candidatesOf(portfolio)

// Expected scores: Reference, Theme, Defensive. DEMO_D lacks mandatory evidence: null, never 0.
for (const [id, ...expected] of [
  ["DEMO_A", 80, 82, 78], ["DEMO_B", 80, 80, 80], ["DEMO_C", 73, 72, 74], ["DEMO_D", null, null, null],
  ["SU.PA", 96, 97, 95], ["PRY.MI", 94, 94, 94], ["PWR", 74, 76, 72],
]) {
  const { stars } = [...demo, ...fund].find(candidate => candidate.id === id)
  assert.deepEqual([base, theme, defensive].map(weights => scoreWith(stars, weights)), expected, id)
}

// Ranks: A and B are tied with the official weights; Theme puts A first, Defensive puts B first.
const ranks = weights => Object.fromEntries(compareWeights(demo, reference, weights).map(row => [row.id, row.simulated.rank]))
assert.deepEqual(ranks(base), { DEMO_A: 1, DEMO_B: 1, DEMO_C: 3, DEMO_D: null })
assert.deepEqual(ranks(theme), { DEMO_A: 1, DEMO_B: 2, DEMO_C: 3, DEMO_D: null })
assert.deepEqual(ranks(defensive), { DEMO_A: 2, DEMO_B: 1, DEMO_C: 3, DEMO_D: null })
const [a, b, , d] = compareWeights(demo, reference, defensive)
assert.deepEqual([a.deltaPoints, a.rankChanged, a.profileChanged], [-2, true, false])
assert.deepEqual([b.deltaPoints, b.rankChanged], [0, false])
assert.deepEqual([d.deltaPoints, d.rankChanged, d.profileChanged], [null, false, false])

// The official weights give back the score of the engine for every company, and change nothing.
const same = compareWeights(fund, reference, base)
for (const row of same) {
  assert.equal(row.simulated.score, portfolio.getCurrentScore(row.id).globalScore, row.id)
  assert.deepEqual([row.deltaPoints, row.rankChanged, row.profileChanged], [0, false, false])
}
assert.deepEqual(profileChanges(same), { real: { companies: 3, up: 0, down: 0 }, simulated: { companies: 175, up: 0, down: 0 } })

// Profile changes: up and down add up to the changes, real and simulated stay apart.
for (const weights of [theme, defensive]) {
  const rows = compareWeights(fund, reference, weights)
  const { real, simulated } = profileChanges(rows)
  assert.equal(real.up + real.down, rows.filter(row => row.profileChanged && !row.simulatedData).length)
  assert.equal(simulated.up + simulated.down, rows.filter(row => row.profileChanged && row.simulatedData).length)
}
// Results quoted in docs/methodology.md, section 8.
const changesWith = weights => profileChanges(compareWeights(fund, reference, weights))
for (const [weights, simulated] of [[theme, 14], [defensive, 5]]) {
  const changes = changesWith(weights)
  assert.deepEqual([changes.real.up + changes.real.down, changes.simulated.up + changes.simulated.down], [0, simulated])
}
const real = fund.filter(candidate => !candidate.simulatedData)
assert.ok([theme, defensive].every(weights => compareWeights(real, reference, weights).every(row => !row.rankChanged)))
const tilted = compareWeights(real, reference, { ...reference, thematicExposure: 20, resilience: 35 })
assert.deepEqual(Object.fromEntries(tilted.map(row => [row.id, [row.simulated.score, row.simulated.rank]])),
  { "PRY.MI": [94, 1], "SU.PA": [93, 2], PWR: [68, 3] })
const stars = (...values) => Object.fromEntries(order.map((pillar, i) => [pillar, values[i]]))
const border = [{ id: "X", name: "X", stars: stars(5, 3, 3, 3, 2), simulatedData: false }]   // 70 → 73 or 67
assert.deepEqual(profileChanges(compareWeights(border, reference, defensive)).real, { companies: 1, up: 0, down: 1 })

// Weights that do not add up to 100 are refused, with a clear message.
for (const [change, message] of [
  [{ resilience: 25 }, "The weights add up to 105%, not 100%: remove 5 points. Nothing is calculated."],
  [{ resilience: 19 }, "The weights add up to 99%, not 100%: add 1 point. Nothing is calculated."],
  [{ resilience: NaN }, "Enter a weight from 0 to 100 for each pillar."],
  [{ resilience: -5, innovation: 40 }, "Enter a weight from 0 to 100 for each pillar."],
]) {
  const weights = { ...reference, ...change }
  assert.equal(weightsProblem(weights), message)
  assert.throws(() => scoreWith(demo[0].stars, weights))
  assert.throws(() => compareWeights(demo, reference, weights))
}
// Decimal weights are accepted: 33.3 + 16.7 + 15 + 15 + 20 is 100 despite binary noise.
assert.equal(weightsProblem({ ...reference, thematicExposure: 33.3, digitalMaturity: 16.7 }), null)
assert.deepEqual(reference, untouched, "the official weights are never modified")

// The page shows the bounds and the questions of the scoring engine, and the bands of profile().
const engine = JSON.parse(process.argv[3])
for (const name of ["EXPOSURE_BOUNDS", "MARGIN_BOUNDS", "DEBT_BOUNDS", "RD_THRESHOLD", "MIN_ANSWERS"]) {
  assert.deepEqual(scales[name], engine[name], name)
}
assert.deepEqual(Object.fromEntries(Object.entries(scales.checklists).map(([pillar, list]) => [pillar, Object.keys(list)])), engine.CHECKLISTS)
assert.deepEqual(scales.intervals([10, 25, 50, 75], "%"), ["< 10%", "10% to < 25%", "25% to < 50%", "50% to < 75%", "≥ 75%"])
for (const [from, to, name] of scales.profileBands) {
  assert.equal(profile(from), name)
  assert.equal(profile(to === 100 ? 100 : to - 0.01), name)
}
