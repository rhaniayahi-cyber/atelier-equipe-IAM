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
assert.equal(lens.getCurrentScore("IXN-205"), null) // not evaluated: no score at all, never 0
assert.equal(lens.getCurrentScore("SU.PA").status, "pending")
assert.equal(lens.getCurrentScore("SU.PA").globalScore, null)

// Dashboard: 179 positions, 178 companies, 0 evaluated, 3 pending, 175 without evaluation.
const rows = buildPositionRows(lens)
const summary = summarize(rows)
assert.equal(summary.positions, 179)
assert.equal(summary.companies, 178)
assert.deepEqual([summary.evaluated, summary.pending, summary.notEvaluated, summary.suspended], [0, 3, 175, 0])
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
assert.equal(byWeight(rows)[0].id, "STA-010")
assert.equal(byWeight(rows).at(-1).weightPct, Math.min(...rows.map(r => r.weightPct)))

// The validator refuses a portfolio flagged as simulated or with a duplicate position.
const http = globalThis.fetch
for (const corrupt of [
  d => d.simulated = true,
  d => d.positions.push(d.positions[0]),
  d => d.positions[0].weightPct = 0,
  d => d.scores[0].globalScore = 0,
]) {
  const invalid = await (await http(base + "api/digitallens-portfolio.json")).json()
  corrupt(invalid)
  document.baseURI = base + "invalid-" + Math.random() + "/"
  globalThis.fetch = async () => Response.json(invalid)
  await assert.rejects(loadSnapshot("portfolio"), /Données invalides/)
}
globalThis.fetch = http

console.log("portfolio: 179 positions, 178 companies, 3 pending")
