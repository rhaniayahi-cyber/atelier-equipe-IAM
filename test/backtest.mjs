// Node 24 loads the backtest CSV through frontend/shared/api.ts, as the Backtest page does.
import assert from "node:assert/strict"
import { BACKTEST_FILES, loadBacktestFile, parseCsv } from "../frontend/shared/api.ts"

const base = process.argv[2]
globalThis.document = { baseURI: base + "index.html#backtest" }

// Every allowed file loads, with a header and at least one row.
for (const name of BACKTEST_FILES) {
  const rows = await loadBacktestFile(name)
  assert.ok(rows.length >= 2, name)
}

// nav_monthly.csv: 145 lines = header + 144 month ends (2014-12 base 100 to 2026-11).
const nav = await loadBacktestFile("nav_monthly.csv")
assert.equal(nav.length, 145)
assert.deepEqual(nav[0], ["month", "fund", "fund_unhedged", "msci_world"])
assert.deepEqual(nav[1], ["2014-12", "100.000000", "100.000000", "100.000000"])
assert.deepEqual(nav.at(-1), ["2026-11", "564.077400", "627.897000", "374.363400"])

// Quoted company names keep their comma. Each line carries the ISIN of the company (179 distinct).
const positions = await loadBacktestFile("positions_2026-11.csv")
assert.equal(positions.length, 180)
assert.ok(positions.every(row => row.length === 6))
assert.deepEqual(positions[0], ["id", "isin", "company", "pocket", "country", "weight"])
assert.deepEqual(positions[1].slice(0, 3), ["STA-010", "US04626A1034", "Astera Labs, Inc."])
assert.equal(new Set(positions.slice(1).map(row => row[1])).size, 179)

// Each call gets its own copy: changing one result never changes the next.
nav.length = 0
assert.equal((await loadBacktestFile("nav_monthly.csv")).length, 145)

// The parser on its own.
assert.deepEqual(parseCsv('a,b\r\n"x, y","say ""hi"""\n\n'), [["a", "b"], ["x, y", 'say "hi"']])

// Same error message as DigitalLens for a file that cannot be loaded.
document.baseURI = base + "missing/"
globalThis.fetch = async () => new Response("", { status: 404 })
await assert.rejects(loadBacktestFile("key_metrics.csv"), /impossible de charger backtest\/key_metrics\.csv \(HTTP 404\)/)

console.log(`backtest: ${BACKTEST_FILES.length} files loaded through api.ts`)
