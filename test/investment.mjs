// Node 24 checks the largest sector overweight and underweight of the Investment page (issue #1),
// first on other data, then on the workshop data served by the API.
import assert from "node:assert/strict"
import { gapText, sectorGaps, sectorGapsHtml, sectorSourceHtml } from "../frontend/dashboard/sector-gaps.ts"

const text = html => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
const row = (key, fundWeight, benchmarkWeight) => ({ key, fundWeight, benchmarkWeight, activeWeight: 999 })

// 1. Other data: the gap is computed from the two weights, never read from activeWeight.
const rows = [
  row("Energy", 10, 4.5),          // +5.5
  row("Utilities", 30, 18.125),    // +11.875, largest overweight
  row("Technology", 5, 17.333),    // −12.333, largest underweight
  row("Healthcare", 0, 9.9),       // −9.9
  row(null, 0, 20),                // unclassified: left out
]
const gaps = sectorGaps(rows)
assert.equal(gaps.overweight.sector, "Utilities")
assert.equal(gaps.overweight.gap, 11.875)
assert.equal(gaps.underweight.sector, "Technology")
assert.ok(Math.abs(gaps.underweight.gap + 12.333) < 1e-9)
assert.equal(gapText(gaps.overweight.gap), "+11.88 pt")
assert.equal(gapText(gaps.underweight.gap), "−12.33 pt")

// Tie: the first sector in API order wins.
assert.equal(sectorGaps([row("A", 6, 1), row("B", 7, 2)]).overweight.sector, "A")

// One side missing: null, shown as "None".
const onlyUnder = sectorGaps([row("A", 1, 3), row("B", 2, 2)])
assert.equal(onlyUnder.overweight, null)
assert.equal(onlyUnder.underweight.sector, "A")
assert.match(text(sectorGapsHtml([row("A", 1, 3)])), /Largest overweight None Largest underweight A −2\.00 pt/)
assert.deepEqual(sectorGaps([]), { overweight: null, underweight: null })

// Formats: always two decimals and a sign; a gap that rounds to zero has no sign.
assert.equal(gapText(0.004), "0.00 pt")
assert.equal(gapText(-0.004), "0.00 pt")
assert.equal(gapText(3), "+3.00 pt")

// Names are escaped.
assert.match(sectorGapsHtml([row("<b>", 2, 1)]), /&lt;b&gt;/)

// 2. Workshop data served by the API.
const base = process.argv[2]
const data = await (await fetch(new URL("api/workshop.json", base))).json()
const live = sectorGaps(data.portfolio.exposures.sectors)
assert.equal(live.overweight.sector, "Industrials")
assert.equal(gapText(live.overweight.gap), "+8.34 pt")
assert.equal(live.underweight.sector, "Healthcare")
assert.equal(gapText(live.underweight.gap), "−7.15 pt")
const summary = text(sectorGapsHtml(data.portfolio.exposures.sectors))
assert.match(summary, /Largest overweight Industrials \+8\.34 pt Portfolio 27% · Benchmark 18\.66%/)
assert.match(summary, /Largest underweight Healthcare −7\.15 pt Portfolio 0% · Benchmark 7\.15%/)
const source = text(sectorSourceHtml(data.benchmark))
assert.match(source, /Source: workshop API — positions\.csv, Reference index at 2026-12-10 \(benchmark\.csv\)/)

console.log("investment: sector gaps OK")
