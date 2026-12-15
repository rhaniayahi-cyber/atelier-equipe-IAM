// Node 24 runs the Dashboard figures (frontend/dashboard/metrics.ts) on the demo data served by the API,
// like test/companies.mjs.
import assert from "node:assert/strict"
import { loadDigitalLens } from "../frontend/shared/api.ts"
import { buildAlerts, buildPositionRows, pocketBreakdown, profile, summarize } from "../frontend/dashboard/metrics.ts"

const base = process.argv[2]
globalThis.document = { baseURI: base + "index.html#dashboard" }

const lens = await loadDigitalLens()
const rows = buildPositionRows(lens)

// Four positions, in the order of the data, with their name, pocket and weight.
assert.deepEqual(rows.map(row => row.id), ["DEMO_A", "DEMO_B", "DEMO_C", "DEMO_D"])
assert.deepEqual(rows.map(row => row.weightPct), [7, 6, 9, 4])
assert.equal(rows[0].name, "Entreprise fictive DEMO_A")

// Scores are read as provided, never recalculated; DEMO_D stays suspended, never 0.
assert.deepEqual(rows.map(row => row.score), [80, 80, 73, null])
const d = rows.find(row => row.id === "DEMO_D")
assert.equal(d.status, "suspended")
assert.equal(d.score, null)
assert.equal(d.profile, null)
assert.equal(d.coveragePct, 88.89)

// Unknown momentum ranks are kept as null (shown "—"), never turned into 0.
assert.deepEqual(rows.map(row => row.momentumRank), [null, null, null, null])

// Profiles follow docs/methodology.md, section 6 (lower bound included).
assert.deepEqual(rows.map(row => row.profile), ["Favourable", "Favourable", "Favourable", null])
assert.equal(profile(100), "Very favourable")
assert.equal(profile(85), "Very favourable")
assert.equal(profile(84.99), "Favourable")
assert.equal(profile(70), "Favourable")
assert.equal(profile(69.99), "Intermediate")
assert.equal(profile(55), "Intermediate")
assert.equal(profile(54.99), "Fragile")
assert.equal(profile(40), "Fragile")
assert.equal(profile(39.99), "Very fragile")
assert.equal(profile(20), "Very fragile")
assert.equal(profile(null), null)

// Key figures: total weight 26 %, 3 evaluated, 1 suspended, average of the evaluated scores only.
const summary = summarize(rows)
assert.equal(summary.positions, 4)
assert.equal(summary.companies, 4)
assert.equal(summary.totalWeightPct, 26)
assert.equal(summary.evaluated, 3)
assert.equal(summary.suspended, 1)
assert.equal(summary.pending, 0)
assert.equal(summary.notEvaluated, 0)
assert.equal(summary.averageScore, (80 + 80 + 73) / 3)

// Pockets: real weights next to the 45 / 45 / 10 targets, without rescaling the 26 % sample to 100.
const breakdown = pocketBreakdown(rows)
assert.deepEqual(breakdown.pockets, [
  { pocket: "core", positions: 1, weightPct: 9, targetPct: 45, gapPts: -36 },
  { pocket: "satellite", positions: 3, weightPct: 17, targetPct: 45, gapPts: -28 },
  { pocket: "startup", positions: 0, weightPct: 0, targetPct: 10, gapPts: -10 },
])
assert.equal(breakdown.sampleTotalPct, 26)
assert.equal(breakdown.unassignedPct, 0)

// Alerts on the demo data: DEMO_D is missing evidence; no exposure is at 2 stars or fewer.
assert.deepEqual(buildAlerts(rows), [{ kind: "missingEvidence", id: "DEMO_D", name: "Entreprise fictive DEMO_D" }])

// Low exposure is flagged at 2 stars or fewer, whatever the score; an unknown weight is not counted as 0.
const lowExposure = { ...rows[0], id: "LOW", name: "Low", exposureStars: 2 }
const atThree = { ...rows[1], id: "THREE", name: "Three", exposureStars: 3 }
const unknown = { ...rows[2], id: "UNKNOWN", name: "Unknown", weightPct: null, pocket: null, status: "pending", score: null }
assert.deepEqual(buildAlerts([lowExposure, atThree]), [{ kind: "lowExposure", id: "LOW", name: "Low" }])
assert.deepEqual(summarize([unknown]), {
  positions: 1, companies: 1, totalWeightPct: 0, evaluatedWeightPct: 0, realEvidenceWeightPct: 0, evaluated: 0,
  evaluatedReal: 0, evaluatedSimulated: 0, suspended: 0, pending: 1, notEvaluated: 0, averageScore: null,
})
// Real and simulated are counted apart: a score resting on simulated evidence never counts as real.
const real = { ...rows[0], id: "REAL", weightPct: 2, status: "evaluated", simulatedData: false }
const drawn = { ...rows[0], id: "DRAWN", weightPct: 3, status: "evaluated", simulatedData: true }
const split = summarize([real, drawn, { ...real, pocket: "satellite", weightPct: 1 }])
assert.deepEqual([split.evaluatedReal, split.evaluatedSimulated, split.realEvidenceWeightPct, split.evaluatedWeightPct], [1, 1, 3, 6])
// Real coverage: weight of the evaluated positions only (a suspended or pending score does not cover the fund).
assert.equal(summary.evaluatedWeightPct, rows.filter(row => row.status === "evaluated").reduce((t, row) => t + row.weightPct, 0))
assert.ok(summary.evaluatedWeightPct < summary.totalWeightPct)

// One alert per company and kind, even with two positions (two pockets); missing evidence comes first.
const twoPockets = [{ ...lowExposure, pocket: "core" }, { ...lowExposure, pocket: "satellite" }]
const suspendedLow = { ...rows[3], id: "SUSP", name: "Susp", status: "suspended", exposureStars: 1 }
assert.deepEqual(buildAlerts([...twoPockets, suspendedLow]).map(a => [a.kind, a.id]),
  [["missingEvidence", "SUSP"], ["lowExposure", "LOW"], ["lowExposure", "SUSP"]])
assert.equal(pocketBreakdown([unknown, rows[0]]).sampleTotalPct, 7)
