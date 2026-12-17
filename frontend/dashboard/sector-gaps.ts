// Largest sector overweight and underweight of the Investment page (issue #1).
// Pure functions only: no DOM and no CSS import, so Node can test this file (test/investment.mjs).
import { escape } from "../format.ts"
import type { Exposure } from "../types.ts"

export type SectorGap = { sector: string; fundWeight: number; benchmarkWeight: number; gap: number }
export type SectorGaps = { overweight: SectorGap | null; underweight: SectorGap | null }

const twoDecimals = new Intl.NumberFormat("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const percent = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 })

// Gap in percentage points, always signed with two decimals: "+8.34 pt", "−7.15 pt", "0.00 pt".
export function gapText(points: number) {
  const rounded = Math.round(points * 100) / 100
  const sign = rounded > 0 ? "+" : rounded < 0 ? "−" : ""
  return `${sign}${twoDecimals.format(Math.abs(rounded))} pt`
}

// Gap of each sector = portfolio weight − benchmark weight, both in % (sector exposures of the API).
// Unclassified weights (no sector) are left out. A tie keeps the first sector in API order.
// No sector above (or below) its benchmark weight gives null for that side.
export function sectorGaps(rows: Exposure[]): SectorGaps {
  let overweight: SectorGap | null = null
  let underweight: SectorGap | null = null
  for (const row of rows) {
    if (row.key === null || !Number.isFinite(row.fundWeight) || !Number.isFinite(row.benchmarkWeight)) continue
    const gap = row.fundWeight - row.benchmarkWeight
    const item = { sector: row.key, fundWeight: row.fundWeight, benchmarkWeight: row.benchmarkWeight, gap }
    if (gap > 0 && (overweight === null || gap > overweight.gap)) overweight = item
    if (gap < 0 && (underweight === null || gap < underweight.gap)) underweight = item
  }
  return { overweight, underweight }
}

// The detail line keeps its small size inside .facts (style.css enlarges every .facts dd).
function gapFact(title: string, item: SectorGap | null, tone: string) {
  if (item === null) return `<div class="metric"><dt>${title}</dt><dd class="muted">None</dd></div>`
  const weights = `Portfolio ${percent.format(item.fundWeight)}% · Benchmark ${percent.format(item.benchmarkWeight)}%`
  return `<div class="metric"><dt>${title}</dt>
    <dd>${escape(item.sector)} <span class="${tone}" style="white-space: nowrap">${gapText(item.gap)}</span></dd>
    <dd class="metric-detail" style="font-size: 12px">${weights}</dd></div>`
}

// Summary shown at the top of the "Sector weights vs benchmark" panel.
export function sectorGapsHtml(rows: Exposure[]) {
  const { overweight, underweight } = sectorGaps(rows)
  return `
    <dl class="facts" aria-label="Largest sector gaps vs benchmark" style="grid-template-columns: repeat(2, minmax(0, 1fr)); margin-bottom: 14px">
      ${gapFact("Largest overweight", overweight, "up")}
      ${gapFact("Largest underweight", underweight, "down")}
    </dl>`
}

// Provenance line shown at the bottom of the same panel.
export function sectorSourceHtml(benchmark: { name: string; asOf: string }) {
  return `<p class="unit" style="margin-top: 12px">Gap = portfolio weight − benchmark weight, in percentage points.
    Source: workshop API — positions.csv, ${escape(benchmark.name)} at ${escape(benchmark.asOf)} (benchmark.csv),
    sectors from Financial Modeling Prep.</p>`
}
