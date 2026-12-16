// Node 24 loads the Macro and AI files through frontend/shared/api.ts, as the Dashboard does.
import assert from "node:assert/strict"
import { aiFactorText, aiScoreText, expectedReturnText, macroBanner, macroStatus, originMarker, returnRangeText } from "../frontend/shared/ai.ts"
import { loadAi, loadDigitalLens, loadMacro } from "../frontend/shared/api.ts"
import { validateAi, validateMacro } from "../frontend/shared/validate.ts"
import { buildPositionRows, quadrantTable } from "../frontend/dashboard/metrics.ts"

const base = process.argv[2]
globalThis.document = { baseURI: base + "index.html#dashboard" }

// The saved ECB file: valid, with the €STR as risk-free rate when a rate is saved.
const macro = await loadMacro()
assert.equal(macro.riskFreeSeries, "EST.B.EU000A2X2A25.WT")
assert.ok(macro.rates.length === 0 || macro.rates.some(r => r.seriesKey === macro.riskFreeSeries))

// AI profiles of the 178 companies; the 3 real ones keep a real AI score.
const ai = await loadAi()
assert.equal(ai.getProfiles().length, 178)
assert.deepEqual(["SU.PA", "PRY.MI", "PWR"].map(id => [Number(ai.getAiProfile(id).aiScore.toFixed(2)), ai.getAiProfile(id).aiScoreOrigin]),
  [[76.98, "real"], [73.49, "real"], [1.39, "real"]])
assert.equal(ai.getAiProfile("UNKNOWN"), null)

// Shared helpers (Dashboard and company sheet).
const su = ai.getAiProfile("SU.PA"), pry = ai.getAiProfile("PRY.MI")
assert.ok(aiScoreText(su).startsWith("76.98<span class=\"out-of\">/100</span>"))
assert.ok(!aiScoreText(su).includes("partial") && !aiScoreText(su).includes("sim"))
assert.ok(aiScoreText(pry).includes("partial · 2/3"))
assert.equal(aiScoreText(null), '<span class="status">Insufficient evidence</span>')
assert.equal(aiScoreText({ ...su, aiScore: null, aiScoreOrigin: null }), '<span class="status">Insufficient evidence</span>')
assert.ok(aiFactorText(su).includes(">sim</span>"))  // the AI factor is simulated
assert.equal(originMarker("real"), "")
assert.equal(expectedReturnText(null), "—")
if (ai.riskFree) {
  assert.ok(expectedReturnText(su).includes(">sim</span>"))
  assert.equal(returnRangeText(su).split(" · ").length, 3)
}

// Banner: fresh, stale after 7 days, unavailable without a rate (never 0).
const saved = {
  source: "ECB Data Portal (European Central Bank)", retrievedAt: "2026-12-16T10:00:00Z", riskFreeSeries: "EST.B.EU000A2X2A25.WT", simulated: false,
  rates: [
    { seriesKey: "EST.B.EU000A2X2A25.WT", name: "Euro short-term rate (€STR)", valuePct: 2.443, observedOn: "2026-12-15", url: "https://data-api.ecb.europa.eu/" },
    { seriesKey: "FM.D.U2.EUR.4F.KR.DFR.LEV", name: "ECB deposit facility rate", valuePct: 2.5, observedOn: "2026-12-16", url: "https://data-api.ecb.europa.eu/" },
  ],
}
assert.equal(macroStatus(saved, new Date("2026-12-16")), "fresh")
assert.equal(macroStatus(saved, new Date("2026-12-22")), "fresh")
assert.equal(macroStatus(saved, new Date("2026-12-23")), "stale")
assert.equal(macroStatus({ ...saved, rates: [] }), "unavailable")
const banner = macroBanner(saved, new Date("2026-12-16"))
assert.ok(banner.includes("Euro short-term rate (€STR)</strong> 2.443%") && banner.includes("ECB deposit facility rate</strong> 2.50%"))
assert.ok(banner.includes("risk-free rate") && !banner.includes("Stale"))
assert.ok(macroBanner(saved, new Date("2027-01-10")).includes("Stale"))
assert.ok(macroBanner(null).includes("ECB rate unavailable"))

// Validators refuse a 0 standing for a missing value, and an unsaved €STR.
assert.throws(() => validateMacro({ ...saved, rates: [saved.rates[1]] }), /taux BCE/)
const raw = await (await fetch(base + "api/digitallens-ai.json")).json()
const broken = structuredClone(raw)
Object.assign(broken.profiles[0], { aiScore: 0, aiScoreOrigin: null })
assert.throws(() => validateAi(broken), /profil IA/)

// Dashboard rows and the "AI score vs AI factor" table.
const lens = await loadDigitalLens("portfolio")
const rows = buildPositionRows(lens, ai)
assert.ok(rows.every(row => row.ai && row.ai.issuerId === row.id))
const table = quadrantTable(rows)
assert.equal(table.cells.reduce((n, c) => n + c.companies, 0) + table.unclassified, 178)  // STMicroelectronics once
assert.ok(Math.abs(table.cells.reduce((t, c) => t + c.weightPct, 0) - 100.0003) < 1e-9)
assert.deepEqual(table.cells.map(c => c.quadrant), ["opportunity", "pricedIn", "outsideTheme", "bubbleRisk"])
const opportunity = table.cells.find(c => c.quadrant === "opportunity")
assert.ok(opportunity.names.length <= 3)
// Without AI data (demo mode), the rows carry no profile and the columns show "—".
assert.ok(buildPositionRows(lens).every(row => row.ai === null))

console.log(`ai: 178 profiles, ${table.cells.map(c => `${c.quadrant} ${c.companies}`).join(", ")}`)
