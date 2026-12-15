// Node 24 runs the pure functions of the Backtest page (frontend/backtest/charts.ts) on the real CSV files.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { parseCsv } from "../frontend/shared/api.ts"
import {
  bandRuns, barPath, column, columnChart, hedgedMonths, keyFigures, lineChart, lossBars, navIndex, niceTicks,
  percent, ratio, records, segmentedBar, toNumber, topPositions,
} from "../frontend/backtest/charts.ts"

const csv = (name, required) =>
  records(parseCsv(readFileSync(new URL(`../data/backtest/${name}`, import.meta.url), "utf8")), name, required)
const clean = (svg) => assert.doesNotMatch(svg, /NaN|undefined|Infinity/)

// Decimals become percentages only when displayed: 0.156 = 15.6 %.
assert.equal(percent(0.156244), "15.6%")
assert.equal(percent(-0.182903), "-18.3%")
assert.equal(percent(0.05477, 1, true), "+5.5%")
assert.equal(percent(4.640774), "464.1%")
assert.equal(percent(0.45, 0), "45%")
assert.equal(percent(null), "—")
assert.equal(ratio(0.919983), "0.92")
assert.equal(navIndex(564.0774), "564.1")

// An empty cell is "no value", never 0.
assert.equal(toNumber(""), null)
assert.equal(toNumber(undefined), null)
assert.equal(toNumber("0.000000"), 0)
assert.throws(() => records([["month", "fund"]], "x.csv", ["msci_world"]), /x\.csv: missing column msci_world/)

// Key figures: read from key_metrics.csv, never recalculated.
const figures = keyFigures(csv("key_metrics.csv", ["metric", "fund", "fund_unhedged", "msci_world"]))
assert.deepEqual(figures.map((f) => f.fund), ["15.6%", "16.6%", "-18.3%", "0.92", "9.5%", "0.42"])
assert.deepEqual(figures[0], { label: "Annualized return", fund: "15.6%", detail: "Unhedged 16.7% · MSCI World 11.7%" })
// The MSCI World has no tracking error against itself: the tile does not show "0.0%" for it.
assert.equal(figures[4].detail, "Unhedged 10.0%")

// Hedge: matched by month. nav_monthly.csv starts in 2014-12 (base 100), hedge_monthly.csv in 2015-01.
const nav = csv("nav_monthly.csv", ["month", "fund", "fund_unhedged", "msci_world"])
const months = nav.map((row) => row.month)
const hedge = hedgedMonths(months, csv("hedge_monthly.csv", ["month", "hedge_notional_pct_nav"]))
assert.equal(hedge.length, 144)
assert.equal(hedge[0], null)
assert.equal(hedge[1], 0)
assert.equal(hedge.filter((v) => v > 0).length, 29)
assert.deepEqual(bandRuns([false, true, true, false, true]), [[1, 2], [4, 4]])

// Top 10: largest weights first, whatever the order of the file.
const positions = csv("positions_2026-11.csv", ["id", "company", "pocket", "country", "weight"])
const top = topPositions([...positions].reverse())
assert.equal(top.length, 10)
assert.equal(top[0].company, "Astera Labs, Inc.")
assert.equal(top[0].weight, 0.068409)
assert.ok(top.every((p, i) => i === 0 || top[i - 1].weight >= p.weight))

// Round ticks that cover the data.
assert.deepEqual(niceTicks(0, 627.897), [0, 200, 400, 600, 800])
assert.deepEqual(niceTicks(-0.1861, 0), [-0.2, -0.15, -0.1, -0.05, 0])

// Bars: square on the baseline, rounded at the data end.
assert.equal(barPath(10, 20, 8, 30, "top"), "M10,50V24Q10,20 14,20H14Q18,20 18,24V50Z")
assert.ok(barPath(10, 20, 8, 30, "bottom").startsWith("M10,20"))
assert.equal(barPath(0, 0, 0, 10, "top"), "")

// Net asset value chart: first month on the left edge, last month on the right edge.
const series = ["fund", "fund_unhedged", "msci_world"].map((key) => ({ key, label: key, values: column(nav, key), endLabel: true }))
const chart = lineChart({ title: "NAV", width: 720, height: 300, months, series, format: String, includeZero: true,
  reference: { value: 100, label: "Base 100" }, bands: hedge.map((v) => v > 0) })
clean(chart.svg)
assert.equal(chart.x(0), chart.plot.left)
assert.equal(chart.x(143), chart.plot.right)
assert.equal(chart.indexAt(chart.plot.right + 50), 143)
assert.equal(chart.indexAt(chart.plot.left - 50), 0)
assert.ok(chart.y(627.897) < chart.y(100) && chart.y(100) < chart.y(0))
assert.equal((chart.svg.match(/class="chart-band"/g) ?? []).length, bandRuns(hedge.map((v) => v > 0)).length)
assert.match(chart.svg, /aria-label="NAV"/)

// Calendar returns: one bar per year and per series, negative years below the baseline.
const calendar = csv("calendar_returns.csv", ["year", "fund", "fund_unhedged", "msci_world"])
const columns = columnChart({ title: "Years", width: 360, height: 260, categories: calendar.map((r) => r.year),
  series: ["fund", "fund_unhedged", "msci_world"].map((key) => ({ key, label: key, values: column(calendar, key) })) })
clean(columns)
assert.equal((columns.match(/class="chart-bar/g) ?? []).length, 36)
assert.match(columns, /<title>fund, 2018: -4\.5%<\/title>/)
assert.match(columns, /<title>fund, 2026: \+44\.6%<\/title>/)
// On a narrow screen the year labels thin out, but the last (possibly partial) year keeps its label.
assert.match(columns, />2026<\/text>/)
assert.ok((columns.match(/class="chart-tick" x="[\d.]+" y="[\d.]+" text-anchor="middle">\d{4}/g) ?? []).length < 12)

// Stress tests: text is escaped, only the fund carries a value label, a missing value draws no bar.
const stress = lossBars({ title: "Stress <test>", width: 320, labelled: "fund",
  series: [{ key: "fund", label: "Fund" }, { key: "msci_world", label: "MSCI" }],
  groups: [{ label: "Covid & co", values: { fund: -0.182903, msci_world: -0.1861 } }, { label: "Hypothetical", values: { fund: -0.183819, msci_world: null } }] })
clean(stress)
assert.match(stress, /Stress &lt;test&gt;/)
assert.match(stress, /Covid &amp; co/)
assert.equal((stress.match(/class="chart-bar/g) ?? []).length, 3)
assert.equal((stress.match(/class="chart-label"/g) ?? []).length, 2)

// Pockets: one block per pocket; a block too narrow for its label prints none.
const pockets = segmentedBar({ title: "Pockets", width: 300, parts: [
  { key: "core", label: "Core", value: 0.459922 }, { key: "satellite", label: "Satellite", value: 0.471669 }, { key: "startup", label: "Startup", value: 0.068409 }] })
clean(pockets)
assert.equal((pockets.match(/class="chart-segment/g) ?? []).length, 3)
assert.match(pockets, />46\.0%</)
assert.doesNotMatch(pockets, />6\.8%</)
assert.match(pockets, /<title>Startup: 6\.8%<\/title>/)

console.log("backtest charts: formatting, key figures, hedge, top 10 and SVG checked")
