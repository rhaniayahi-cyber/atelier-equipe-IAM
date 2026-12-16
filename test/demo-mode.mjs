// Node 24 checks the Demo mode of the site: the real portfolio filtered on the 3 holdings analysed
// with real evidence (Schneider Electric, Prysmian, Quanta Services), never the fictional set.
// A small fake browser (window + localStorage) is installed before api.ts is imported, as on the site.
import assert from "node:assert/strict"

const base = process.argv[2]
const store = new Map([["digitallens.mode", "demo"]])
globalThis.window = {}
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }
globalThis.document = { baseURI: base + "index.html#dashboard" }

const { DEMO_HOLDINGS, defaultSource, getLatestNews, loadAi, loadDigitalLens, loadSnapshot, setMode } =
  await import("../frontend/shared/api.ts")
const { simulationBanner } = await import("../frontend/shared/ui.ts")
const { buildAlerts, buildPositionRows, byWeight, summarize } = await import("../frontend/dashboard/metrics.ts")

// 1. Demo in the browser = the 3 real holdings, with the Demo banner on every page.
assert.equal(defaultSource(), "holdings")
const lens = await loadDigitalLens()
assert.equal(lens.demo, true)
assert.equal(lens.simulated, false)
assert.deepEqual(lens.getCompanies().map(c => c.issuerId).sort(), [...DEMO_HOLDINGS].sort())
assert.ok(!lens.getCompanies().some(c => c.issuerId.startsWith("DEMO_")), "the fictional set is never shown")
const banner = simulationBanner(lens.simulated)
assert.ok(banner.includes("<strong>Demo</strong> — 3 holdings analysed with real evidence from their annual reports. The AI factor is simulated."))
assert.ok(!banner.includes("fictional"))

// 2. Real data, as in the Portfolio mode: same scores, evidence and weights (nothing renormalised).
const full = await loadSnapshot("portfolio")
for (const id of DEMO_HOLDINGS) {
  assert.equal(lens.hasSimulatedData(id), false, `${id} rests on real evidence`)
  assert.ok(lens.getEvidence(id).length > 0, `${id} has evidence`)
  assert.deepEqual(lens.getEvidence(id), full.evidence.filter(e => e.issuerId === id))
  assert.deepEqual(lens.getIndicators(id), full.indicators.filter(i => i.issuerId === id))
  assert.deepEqual(lens.getCurrentScore(id), full.scores.filter(s => s.issuerId === id).sort((a, b) => b.evaluatedAt.localeCompare(a.evaluatedAt))[0])
}
assert.deepEqual(lens.getPositions(), full.positions.filter(p => DEMO_HOLDINGS.includes(p.issuerId)))
const total = lens.getPositions().reduce((sum, p) => sum + p.weightPct, 0)
assert.ok(total > 0 && total < 5, `real weights in % of the fund, not rescaled to 100 (${total})`)

// 3. Prysmian is evaluated since its resilience Q3 answer: 3 of 3 evaluated, no "Missing evidence" alert,
// and the average is recalculated on the 3 scores.
const ai = await loadAi()
const rows = buildPositionRows(lens, ai)
const prysmian = rows.find(r => r.id === "PRY.MI")
assert.equal(prysmian.status, "evaluated")
assert.equal(prysmian.score, 94)
assert.ok(!buildAlerts(byWeight(rows)).some(a => a.kind === "missingEvidence"))
assert.deepEqual([summarize(rows).evaluated, summarize(rows).companies, summarize(rows).suspended], [3, 3, 0])
assert.equal(summarize(rows).averageScore, (96 + 94 + 74) / 3)
assert.equal(summarize(rows).totalWeightPct, total)
// "Fund covered": real evidence only = including simulated in Demo, so the Dashboard shows one value.
assert.equal(summarize(rows).realEvidenceWeightPct, summarize(rows).evaluatedWeightPct)

// 4. AI score, AI factor, expected return and news of the 3 holdings.
for (const id of DEMO_HOLDINGS) assert.ok(ai.getAiProfile(id), `${id} has an AI profile`)
assert.ok(rows.every(r => r.ai), "every row carries its AI profile")
const news = await getLatestNews(DEMO_HOLDINGS, 3)
assert.ok(news.length > 0 && news.every(n => DEMO_HOLDINGS.includes(n.issuerId)))

// 5. Portfolio mode: the whole portfolio, without the Demo banner.
setMode("portfolio")
assert.equal(defaultSource(), "portfolio")
assert.ok((await loadDigitalLens()).getCompanies().length > 3)
assert.equal(simulationBanner(false), "")
// The fictional set stays available by name, for the tests.
assert.ok((await loadDigitalLens("demo")).getCompanies().every(c => c.issuerId.startsWith("DEMO_")))

console.log(`demo mode: ${lens.getCompanies().map(c => c.name).join(", ")} · ${total.toFixed(2)}% of the fund`)
