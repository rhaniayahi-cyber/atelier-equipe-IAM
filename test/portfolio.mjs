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
// Every company is pending until the scoring engine exists: score null, never 0.
// Ids are stable by ISIN: universe ticker (SU.PA), else the ISIN itself (Xiaomi). Never a backtest id.
assert.ok(lens.getCompanies().every(c => !/^(IXN|GRID|STA)-/.test(c.issuerId)))
assert.equal(lens.getCompany("KYG9830T1067").name, "XIAOMI CORPORATION")
// Trap: Quanta Computer (Taiwan) keeps its ISIN, only Quanta Services is PWR.
assert.equal(lens.getCompany("TW0002382009").name, "QUANTA COMPUTER INC.")
assert.deepEqual(lens.getPositions().filter(p => p.issuerId === "PWR").map(p => p.pocket), ["satellite"])
for (const id of ["KYG9830T1067", "SU.PA"]) {
  assert.equal(lens.getCurrentScore(id).status, "pending")
  assert.equal(lens.getCurrentScore(id).globalScore, null)
}
// Simulated data badge: on the 175 simulated companies, never on the 3 real ones.
assert.equal(lens.hasSimulatedData("KYG9830T1067"), true)
for (const id of ["SU.PA", "PRY.MI", "PWR"]) assert.equal(lens.hasSimulatedData(id), false)
assert.equal(lens.getCompanies().filter(c => lens.hasSimulatedData(c.issuerId)).length, 175)

// Dashboard: 179 positions, 178 companies, 0 evaluated, 178 pending.
const rows = buildPositionRows(lens)
const summary = summarize(rows)
assert.equal(summary.positions, 179)
assert.equal(summary.companies, 178)
assert.deepEqual([summary.evaluated, summary.pending, summary.notEvaluated, summary.suspended], [0, 178, 0, 0])
// 176 positions carry the badge: 175 companies, STMicroelectronics twice (Core and Satellite).
assert.equal(rows.filter(row => row.simulatedData).length, 176)
assert.ok(rows.filter(row => ["SU.PA", "PRY.MI", "PWR"].includes(row.id)).every(row => !row.simulatedData))
assert.equal(summary.averageScore, null)
assert.ok(Math.abs(summary.totalWeightPct - 100.0003) < 1e-9)
assert.ok(isFullPortfolio(summary.totalWeightPct))
assert.ok(!isFullPortfolio(26))

const breakdown = pocketBreakdown(rows)
assert.deepEqual(breakdown.pockets.map(p => [p.pocket, p.positions, Number(p.weightPct.toFixed(4))]),
  [["core", 78, 45.9923], ["satellite", 100, 47.1671], ["startup", 1, 6.8409]])
assert.equal(breakdown.unassignedPct, 0)
assert.deepEqual(buildAlerts(rows), []) // no stars yet, no suspended score

// Table order: largest weight first (Astera Labs, the only Startup position).
assert.equal(byWeight(rows)[0].id, "US04626A1034")
assert.equal(byWeight(rows).at(-1).weightPct, Math.min(...rows.map(r => r.weightPct)))

// The validator refuses a portfolio flagged as simulated or with a duplicate position.
const http = globalThis.fetch
for (const corrupt of [
  d => d.simulated = true,
  d => d.positions.push(d.positions[0]),
  d => d.positions[0].weightPct = 0,
  d => d.scores[0].globalScore = 0,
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

console.log("portfolio: 179 positions, 178 companies pending, 175 with simulated data")
