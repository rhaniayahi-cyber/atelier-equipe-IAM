// Node 24 runs the Companies filters (frontend/research/filters.ts) on the demo data served by the API,
// like test/data-access.mjs.
import assert from "node:assert/strict"
import { loadDigitalLens } from "../frontend/shared/api.ts"
import { buildRows, filterRows, NO_FILTER } from "../frontend/research/filters.ts"

const base = process.argv[2]
globalThis.document = { baseURI: base + "index.html#companies" }

const lens = await loadDigitalLens()
const rows = buildRows(lens)
const ids = filters => filterRows(rows, { ...NO_FILTER, ...filters }).map(row => row.id)

// One row per company, with pocket, weight, score out of 100 or null, and coverage.
assert.deepEqual(rows.map(row => row.id), ["DEMO_A", "DEMO_B", "DEMO_C", "DEMO_D"])
const d = rows.find(row => row.id === "DEMO_D")
assert.equal(d.pocket, "satellite")
assert.equal(d.weightPct, 4)
assert.equal(d.score, null)
assert.equal(d.status, "suspended")
assert.equal(d.coveragePct, 88.89)
assert.deepEqual(d.missingPillars, ["financialStrength"])
assert.equal(rows.find(row => row.id === "DEMO_A").score, 80)

// Example of task B3: Satellite + suspended gives DEMO_D.
assert.deepEqual(ids({ pocket: "satellite", status: "suspended" }), ["DEMO_D"])

// Search ignores case: "demo_a" finds DEMO_A.
assert.deepEqual(ids({ query: "demo_a" }), ["DEMO_A"])
assert.deepEqual(ids({ query: "DEMO_A" }), ["DEMO_A"])

// Search on activity, without accents.
assert.deepEqual(ids({ query: "construction" }), ["DEMO_D"])
assert.deepEqual(ids({ query: "equipements" }), ["DEMO_A", "DEMO_C"])

// Pocket, pillar, status and data availability.
assert.deepEqual(ids({ pocket: "core" }), ["DEMO_C"])
assert.deepEqual(ids({ pocket: "startup" }), [])
assert.deepEqual(ids({ status: "evaluated" }), ["DEMO_A", "DEMO_B", "DEMO_C"])
assert.deepEqual(ids({ pillar: "financialStrength", status: "suspended" }), ["DEMO_D"])
assert.deepEqual(ids({ pillar: "resilience", status: "suspended" }), [])
assert.deepEqual(ids({ data: "missing" }), ["DEMO_D"])
assert.deepEqual(ids({ data: "complete" }), ["DEMO_A", "DEMO_B", "DEMO_C"])
assert.deepEqual(ids({ pillar: "resilience", data: "missing" }), [])

// An empty list is possible; the page then shows "No results".
assert.deepEqual(ids({ query: "no such company" }), [])
assert.deepEqual(ids({}), ["DEMO_A", "DEMO_B", "DEMO_C", "DEMO_D"])
