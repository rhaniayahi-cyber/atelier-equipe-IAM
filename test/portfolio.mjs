// Node 24 loads the real IAM portfolio through frontend/shared/api.ts and runs the Dashboard figures on it.
import assert from "node:assert/strict"
import { getMode, loadDigitalLens, loadSnapshot } from "../frontend/shared/api.ts"
import { buildAlerts, buildPositionRows, byWeight, isFullPortfolio, pocketBreakdown, summarize } from "../frontend/dashboard/metrics.ts"

const base = process.argv[2]
globalThis.document = { baseURI: base + "index.html#dashboard" }

// Outside a browser the default stays the demo, so the other tests keep their fixed data set.
assert.equal(getMode(), "demo")

const lens = await loadDigitalLens("portfolio")
assert.equal(lens.simulated, false)
assert.equal(lens.getPositions().length, 179)
assert.equal(lens.getCompanies().length, 178)
// Ids are stable by ISIN: universe ticker (SU.PA), else the ISIN itself (Xiaomi). Never a backtest id.
assert.ok(lens.getCompanies().every(c => !/^(IXN|GRID|STA)-/.test(c.issuerId)))
assert.equal(lens.getCompany("KYG9830T1067").name, "XIAOMI CORPORATION")
// Trap: Quanta Computer (Taiwan) keeps its ISIN, only Quanta Services is PWR.
assert.equal(lens.getCompany("TW0002382009").name, "QUANTA COMPUTER INC.")
assert.deepEqual(lens.getPositions().filter(p => p.issuerId === "PWR").map(p => p.pocket), ["satellite"])
// Scores of the DigitalLens engine (backend/scoring.py). A suspended score stays null, never 0.
assert.deepEqual(["SU.PA", "PRY.MI", "PWR", "TW0002382009"].map(id => [lens.getCurrentScore(id).status, lens.getCurrentScore(id).globalScore]),
  [["evaluated", 96], ["evaluated", 94], ["evaluated", 74], ["evaluated", 65]])
assert.equal(lens.getCurrentScore("KYG9830T1067").status, "evaluated")
// Simulated data badge: on the 175 simulated companies, never on the 3 real ones.
assert.equal(lens.hasSimulatedData("KYG9830T1067"), true)
for (const id of ["SU.PA", "PRY.MI", "PWR"]) assert.equal(lens.hasSimulatedData(id), false)
assert.equal(lens.getCompanies().filter(c => lens.hasSimulatedData(c.issuerId)).length, 175)

// Dashboard: 179 positions, 178 companies, all evaluated (Prysmian since its resilience Q3 answer).
const rows = buildPositionRows(lens)
const summary = summarize(rows)
assert.equal(summary.positions, 179)
assert.equal(summary.companies, 178)
assert.deepEqual([summary.evaluated, summary.pending, summary.notEvaluated, summary.suspended], [178, 0, 0, 0])
// Coverage including simulated: every position.
assert.ok(Math.abs(summary.evaluatedWeightPct - 100.0003) < 1e-9)
// Real evidence only: Schneider (0.2056 %), Quanta Services (0.2083 %) and Prysmian (0.1935 %).
assert.ok(Math.abs(summary.realEvidenceWeightPct - 0.6074) < 1e-9)
assert.deepEqual([summary.evaluatedReal, summary.evaluatedSimulated, summary.suspended], [3, 175, 0])
// 176 positions carry the badge: 175 companies, STMicroelectronics twice (Core and Satellite).
assert.equal(rows.filter(row => row.simulatedData).length, 176)
assert.ok(rows.filter(row => ["SU.PA", "PRY.MI", "PWR"].includes(row.id)).every(row => !row.simulatedData))
assert.ok(Math.abs(summary.averageScore - 11938 / 178) < 1e-9) // mean of the 178 evaluated scores (67.0674)
assert.deepEqual(rows.filter(row => row.id === "SU.PA").map(row => [row.score, row.profile]), [[96, "Very favourable"]])
assert.deepEqual(rows.filter(row => row.id === "PWR").map(row => [row.score, row.profile]), [[74, "Favourable"]])
assert.deepEqual(rows.filter(row => row.id === "PRY.MI").map(row => [row.score, row.profile]), [[94, "Very favourable"]])
assert.ok(rows.filter(row => row.status === "suspended").every(row => row.score === null && row.profile === null))
assert.ok(Math.abs(summary.totalWeightPct - 100.0003) < 1e-9)
assert.ok(isFullPortfolio(summary.totalWeightPct))
assert.ok(!isFullPortfolio(26))

const breakdown = pocketBreakdown(rows)
assert.deepEqual(breakdown.pockets.map(p => [p.pocket, p.positions, Number(p.weightPct.toFixed(4))]),
  [["core", 78, 45.9923], ["satellite", 100, 47.1671], ["startup", 1, 6.8409]])
assert.equal(breakdown.unassignedPct, 0)
// Alerts: no suspended score any more, only the 36 companies with low exposure.
const alerts = buildAlerts(byWeight(rows))
assert.deepEqual(alerts.slice(0, 1).map(a => [a.kind, a.id]), [["lowExposure", "US6200763075"]])
assert.equal(alerts.filter(a => a.kind === "missingEvidence").length, 0)
assert.equal(alerts.filter(a => a.kind === "lowExposure").length, 36)
assert.ok(alerts.some(a => a.kind === "lowExposure" && a.id === "TW0002382009")) // 2 stars
assert.equal(new Set(alerts.map(a => a.kind + a.id)).size, alerts.length)

// Table order: largest weight first (Astera Labs, the only Startup position).
assert.equal(byWeight(rows)[0].id, "US04626A1034")
assert.equal(byWeight(rows).at(-1).weightPct, Math.min(...rows.map(r => r.weightPct)))

// The validator refuses a portfolio flagged as simulated or with a duplicate position.
const http = globalThis.fetch
for (const corrupt of [
  d => d.simulated = true,
  d => d.positions.push(d.positions[0]),
  d => d.positions[0].weightPct = 0,
  // A suspended score shown as 0 is refused (no company is suspended in the data: one is made so here).
  d => Object.assign(d.scores.find(s => s.issuerId === "PRY.MI"), { status: "missingEvidence", globalScore: 0 }),
  // Mixed set: a simulated evidence record that does not say so is refused (contract rule 9).
  d => d.evidence.find(e => e.sourceType === "simulated").justification = "Looks like a real disclosure",
  d => d.evidence.find(e => e.sourceType === "simulated").sourceType = "annualReport",
]) {
  const invalid = await (await http(base + "api/digitallens-portfolio.json")).json()
  corrupt(invalid)
  document.baseURI = base + "invalid-" + Math.random() + "/"
  globalThis.fetch = async () => Response.json(invalid)
  await assert.rejects(loadSnapshot("portfolio"), /Données invalides/)
}
globalThis.fetch = http

console.log("portfolio: 179 positions, 178 companies evaluated, 0 suspended, 175 with simulated data")
