// Node 24 exécute directement le même module TypeScript que les futures pages.
import assert from "node:assert/strict"
import { loadDigitalLens, loadReferenceWeights, loadSnapshot } from "../frontend/shared/api.ts"

const base = process.argv[2]
globalThis.document = { baseURI: base + "index.html#research" }
const http = globalThis.fetch
const calls = []
globalThis.fetch = url => {
  calls.push(url)
  return http(url)
}
const [app, snapshot] = await Promise.all([loadDigitalLens(), loadSnapshot()])
assert.deepEqual(calls, [base + "api/digitallens.json"])
assert.equal(app.simulated, true)
assert.deepEqual(app.getCompanies().map(c => app.getCurrentScore(c.issuerId).globalScore), [80, 80, 73, null])
assert.equal(app.getCompany("DEMO_A").issuerId, "DEMO_A")
assert.equal(app.getCompany("absente"), null)
assert.equal(app.getCurrentScore("absente"), null)
assert.equal(app.getCurrentScore("DEMO_D").status, "missingEvidence")
assert.equal(app.getCurrentScore("DEMO_D").pillars.financialStrength.effectiveStars, null)
assert.equal(app.getPositions().reduce((n, p) => n + p.weightPct, 0), 26)
assert.ok(app.getPositions().every(p => p.momentumRank === null))
assert.equal(app.getIndicators("DEMO_D").length, 9)
assert.equal(app.getEvidence("DEMO_D").length, 8)
assert.ok(app.getEvidence("DEMO_D").every(e => e.issuerId === "DEMO_D"))
assert.equal(app.getScenarios().length, 2)
const weights = await loadReferenceWeights()
assert.deepEqual(weights, Object.fromEntries(Object.entries(app.getCurrentScore("DEMO_A").pillars)
  .map(([k, row]) => [k, row.weightPct])))
const revision = await loadDigitalLens("override")
assert.deepEqual(revision.getScoreHistory("DEMO_A").map(s => s.globalScore), [84, 80])
assert.equal(revision.getCurrentScore("DEMO_A").globalScore, 84)
assert.equal(revision.getOverrides("DEMO_A").length, 1)
assert.equal(app.getOverrides().length, 0)
snapshot.companies.length = 0
assert.equal((await loadSnapshot()).companies.length, 4)
assert.equal(app.getCurrentScore("DEMO_A").globalScore, 80)
assert.equal(calls.length, 3)

document.baseURI = base + "erreurs/"
globalThis.fetch = async () => new Response("", {status: 404})
await assert.rejects(loadSnapshot(), /HTTP 404/)
for (const corrupt of [
  d => delete d.companies[0].name,
  d => d.positions[0].simulated = false,
  d => d.indicators[0].issuerId = "absente",
  d => d.scores[0].pillars.resilience.initialStars = 6,
  d => d.scores[3].globalScore = 0,
  d => d.scores.push(d.scores[0]),
]) {
  const invalid = await (await http(base + "api/digitallens.json")).json()
  corrupt(invalid)
  globalThis.fetch = async () => Response.json(invalid)
  await assert.rejects(loadSnapshot(), /Données invalides/)
}
globalThis.fetch = () => http(base + "api/digitallens.json")
assert.equal((await loadSnapshot()).companies.length, 4)
