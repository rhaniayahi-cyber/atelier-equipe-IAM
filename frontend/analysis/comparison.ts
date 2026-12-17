// Comparison of two companies (task D2). Pure functions only: no DOM and no CSS import, so Node can test this
// file (test/compare.mjs). Stars and points are read from the scoring engine; only the gaps are computed here.
import { quantity } from "../format.ts"
import type { CompanyScore, Pillar, Stars } from "../shared/types.ts"
import { pillarLabels, pillars } from "../shared/ui.ts"
import type { PillarSheet } from "./sheet.ts"

export type Side = {
  id: string
  name: string
  simulated: boolean
  score: CompanyScore | null
  sheets: PillarSheet[]
}

// One pillar of one company. Without evidence, stars and points are null: never 0.
export type Cell = { stars: Stars | null, points: number | null, answers: number, questions: number, simulated: boolean }
export type GapRow = { pillar: Pillar, name: string, a: Cell, b: Cell, starsGap: number | null, pointsGap: number | null }
// Gaps are always first company minus second company. A null gap means "not comparable".
export type Comparison = { rows: GapRow[], totalGap: number | null }

// Removes binary noise only (0.1 + 0.2). Gaps are not rounded.
const clean = (value: number) => Math.round(value * 1e9) / 1e9
const gap = (a: number | null, b: number | null) => a === null || b === null ? null : clean(a - b)

function cell(side: Side, pillar: Pillar): Cell {
  const sheet = side.sheets.find((item) => item.pillar === pillar)
  return {
    stars: sheet?.score.effectiveStars ?? null,
    points: sheet?.score.contributionPoints ?? null,
    answers: sheet?.answers ?? 0,
    questions: sheet?.questions.length ?? 0,
    simulated: sheet?.simulated ?? false,
  }
}

export function compareSides(a: Side, b: Side): Comparison {
  return {
    rows: pillars.map((pillar) => {
      const [first, second] = [cell(a, pillar), cell(b, pillar)]
      return {
        pillar, name: pillarLabels[pillar], a: first, b: second,
        starsGap: gap(first.stars, second.stars), pointsGap: gap(first.points, second.points),
      }
    }),
    // A suspended score gives no total, not a partial sum.
    totalGap: gap(a.score?.globalScore ?? null, b.score?.globalScore ?? null),
  }
}

// Pillars with the largest gap in points, the unit of the global score. Several when they are tied, none when equal.
export function largestGaps(rows: GapRow[]): GapRow[] {
  const largest = Math.max(0, ...rows.map((row) => Math.abs(row.pointsGap ?? 0)))
  return largest === 0 ? [] : rows.filter((row) => row.pointsGap !== null && Math.abs(row.pointsGap) === largest)
}

const list = (items: string[]) => items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`
const count = (value: number, unit: string) => `${quantity(value)} ${unit}${value === 1 ? "" : "s"}`

// Plain text, to be escaped by the page.
export function summary(a: Side, b: Side, { rows }: Comparison): string {
  const leader = (row: GapRow) => row.pointsGap! > 0 ? a.name : b.name
  const largest = largestGaps(rows)
  const compared = rows.filter((row) => row.pointsGap !== null)
  const missing = rows.filter((row) => row.pointsGap === null).map((row) =>
    `${row.name} (${list([a, b].filter((_, i) => (i ? row.b : row.a).points === null).map((side) => side.name))})`)
  const main = !compared.length ? "No pillar can be compared."
    : !largest.length ? `Both companies have the same stars on ${missing.length ? "every compared pillar" : "all five pillars"}.`
    : largest.length === 1
      ? `The largest gap is in ${largest[0]!.name}: ${leader(largest[0]!)} leads by ${count(Math.abs(largest[0]!.starsGap!), "star")} (${count(Math.abs(largest[0]!.pointsGap!), "point")}).`
      : `The largest gaps, ${count(Math.abs(largest[0]!.pointsGap!), "point")} each, are in ${list(largest.map((row) => `${row.name} (${leader(row)} leads)`))}.`
  return missing.length ? `${main} Not compared, missing evidence: ${list(missing)}.` : main
}

// The two companies to show: those of the address, completed by the two default holdings.
export const DEFAULT_PAIR = ["SU.PA", "PWR"]
export function pairOf(ids: string[], known: string[]): string[] {
  const pair = [...ids]
  for (const id of [...DEFAULT_PAIR, ...known]) {
    if (pair.length < 2 && known.includes(id) && !pair.includes(id)) pair.push(id)
  }
  return pair
}
