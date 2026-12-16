// Figures of the Dashboard page (task A2). Pure functions only: no DOM and no CSS import,
// so Node can test this file (test/dashboard.mjs).
// Scores are read as provided by the data (backend/scoring.py); they are never recalculated here.
import type { AiProfile, Company, CompanyScore, EvaluationStatus, Pocket, PortfolioPosition, Quadrant, Stars } from "../shared/types.ts"

export const POCKETS: Pocket[] = ["core", "satellite", "startup"]

// Fund targets for each pocket, in % of the total portfolio (docs/data-contract.md, feature/dashboard).
export const POCKET_TARGETS: Record<Pocket, number> = { core: 45, satellite: 45, startup: 10 }

// "suspended" is the on-screen name of missingEvidence; "notEvaluated" means no score at all.
export type PositionStatus = "evaluated" | "suspended" | "pending" | "notEvaluated"

// Score bands of docs/methodology.md, section 6. The lower bound is included.
export type Profile = "Very favourable" | "Favourable" | "Intermediate" | "Fragile" | "Very fragile"
const PROFILE_BANDS: [number, Profile][] = [
  [85, "Very favourable"],
  [70, "Favourable"],
  [55, "Intermediate"],
  [40, "Fragile"],
]

// Alert threshold of docs/methodology.md, section 6: thematic exposure at 2 stars or fewer.
export const LOW_EXPOSURE_MAX_STARS = 2

export type PositionRow = {
  id: string
  name: string
  pocket: Pocket | null
  portfolioDate: string
  weightPct: number | null
  momentumRank: number | null
  score: number | null
  profile: Profile | null
  status: PositionStatus
  coveragePct: number | null
  exposureStars: Stars | null
  // At least one evidence record of the company is simulated: shown with a "Simulated data" badge.
  simulatedData: boolean
  // AI score, AI factor and expected return (backend/ai_profile.py), null without a profile.
  ai: AiProfile | null
}

export type Summary = {
  positions: number
  // Distinct companies: one company can hold two positions (two pockets). Coverage counts companies.
  companies: number
  totalWeightPct: number
  // Coverage: weight of the positions whose company has an evaluated score, in % of the fund.
  // "Real" counts only scores resting on real evidence or universe.csv values (no simulated evidence);
  // evaluatedWeightPct includes the scores built on simulated data. Real and simulated are never mixed silently.
  evaluatedWeightPct: number
  realEvidenceWeightPct: number
  evaluated: number
  evaluatedReal: number
  evaluatedSimulated: number
  suspended: number
  pending: number
  notEvaluated: number
  averageScore: number | null
}

export type PocketShare = {
  pocket: Pocket
  positions: number
  weightPct: number
  targetPct: number
  // Sample weight minus target, in percentage points of the total portfolio.
  gapPts: number
}

export type Breakdown = {
  pockets: PocketShare[]
  // Weight of held positions without a pocket; 0 when every position has one.
  unassignedPct: number
  // Sum of the sample weights. Never rescaled to 100.
  sampleTotalPct: number
}

export type AlertKind = "lowExposure" | "missingEvidence"
export type Alert = { kind: AlertKind, id: string, name: string }

// Read-only access to the AI profiles; loadAi() provides it.
export type AiSource = { getAiProfile(id: string): AiProfile | null }

// Read-only access the dashboard needs; loadDigitalLens() provides it.
export type PortfolioSource = {
  getCompany(id: string): Company | null
  getPositions(): PortfolioPosition[]
  getCurrentScore(id: string): CompanyScore | null
  hasSimulatedData?(id: string): boolean
}

const positionStatus = (status: EvaluationStatus | null): PositionStatus =>
  status === null ? "notEvaluated" : status === "missingEvidence" ? "suspended" : status

export function profile(score: number | null): Profile | null {
  if (score === null) return null
  return PROFILE_BANDS.find(([lower]) => score >= lower)?.[1] ?? "Very fragile"
}

// Held positions at the most recent portfolio date, in the order of the data.
export function buildPositionRows(source: PortfolioSource, ai?: AiSource): PositionRow[] {
  const held = source.getPositions().filter((position) => position.inPortfolio)
  const latest = held.reduce((date, position) => position.portfolioDate > date ? position.portfolioDate : date, "")
  return held.filter((position) => position.portfolioDate === latest).map((position) => {
    const score = source.getCurrentScore(position.issuerId)
    const globalScore = score?.globalScore ?? null
    return {
      id: position.issuerId,
      name: source.getCompany(position.issuerId)?.name ?? position.issuerId,
      pocket: position.pocket,
      portfolioDate: position.portfolioDate,
      weightPct: position.weightPct,
      momentumRank: position.momentumRank,
      score: globalScore,
      profile: profile(globalScore),
      status: positionStatus(score?.status ?? null),
      coveragePct: score?.coveragePct ?? null,
      exposureStars: score?.pillars.thematicExposure.effectiveStars ?? null,
      simulatedData: source.hasSimulatedData?.(position.issuerId) ?? false,
      ai: ai?.getAiProfile(position.issuerId) ?? null,
    }
  })
}

// Adds the known numbers only: an unknown value is left out, never counted as 0.
const sum = (values: (number | null)[]) =>
  values.reduce<number>((total, value) => value === null ? total : total + value, 0)

export function summarize(rows: PositionRow[]): Summary {
  const companies = [...new Map(rows.map((row) => [row.id, row])).values()]
  const count = (status: PositionStatus) => companies.filter((row) => row.status === status).length
  const scores = companies.filter((row) => row.status === "evaluated" && row.score !== null).map((row) => row.score!)
  return {
    positions: rows.length,
    companies: companies.length,
    totalWeightPct: sum(rows.map((row) => row.weightPct)),
    evaluatedWeightPct: sum(rows.filter((row) => row.status === "evaluated").map((row) => row.weightPct)),
    realEvidenceWeightPct: sum(rows.filter((row) => row.status === "evaluated" && !row.simulatedData).map((row) => row.weightPct)),
    evaluated: count("evaluated"),
    evaluatedReal: companies.filter((row) => row.status === "evaluated" && !row.simulatedData).length,
    evaluatedSimulated: companies.filter((row) => row.status === "evaluated" && row.simulatedData).length,
    suspended: count("suspended"),
    pending: count("pending"),
    notEvaluated: count("notEvaluated"),
    averageScore: scores.length ? sum(scores) / scores.length : null,
  }
}

// The weights cover the whole portfolio when they add up to 100 %, within the 0.01 point rounding tolerance
// of the kit (data/research/README.md). They are never rescaled either way.
export const isFullPortfolio = (totalWeightPct: number) => Math.abs(totalWeightPct - 100) <= 0.01

// Largest positions first, for the table.
export const byWeight = (rows: PositionRow[]) =>
  [...rows].sort((a, b) => (b.weightPct ?? -1) - (a.weightPct ?? -1))

// Actual weight per pocket in % of the total portfolio, next to its target. The sample is not rescaled.
export function pocketBreakdown(rows: PositionRow[]): Breakdown {
  const weightOf = (selected: PositionRow[]) => sum(selected.map((row) => row.weightPct))
  return {
    pockets: POCKETS.map((pocket) => {
      const inPocket = rows.filter((row) => row.pocket === pocket)
      const weightPct = weightOf(inPocket)
      return { pocket, positions: inPocket.length, weightPct, targetPct: POCKET_TARGETS[pocket], gapPts: weightPct - POCKET_TARGETS[pocket] }
    }),
    unassignedPct: weightOf(rows.filter((row) => row.pocket === null)),
    sampleTotalPct: weightOf(rows),
  }
}

// Low exposure applies whatever the score (methodology, section 6); a suspended score is missing evidence.
// One alert per company and kind (a company can hold two positions), missing evidence first,
// then in the order of the rows.
export function buildAlerts(rows: PositionRow[]): Alert[] {
  const alerts = new Map<string, Alert>()
  for (const kind of ["missingEvidence", "lowExposure"] as const) {
    for (const row of rows) {
      const raised = kind === "missingEvidence" ? row.status === "suspended"
        : row.exposureStars !== null && row.exposureStars <= LOW_EXPOSURE_MAX_STARS
      if (raised && !alerts.has(kind + row.id)) alerts.set(kind + row.id, { kind, id: row.id, name: row.name })
    }
  }
  return [...alerts.values()]
}

// "AI score vs AI factor" table: one cell per quadrant (thresholds score 50 and factor 1.0, lower bound included).
export const QUADRANTS: Quadrant[] = ["opportunity", "pricedIn", "outsideTheme", "bubbleRisk"]

export type QuadrantCell = {
  quadrant: Quadrant
  companies: number
  // Weight of all the positions of these companies, in % of the fund.
  weightPct: number
  // Largest companies first (by total weight), for a short list in the cell.
  names: string[]
}

export type QuadrantTable = { cells: QuadrantCell[], unclassified: number }

// A company with two positions is counted once, with the weight of both positions.
export function quadrantTable(rows: PositionRow[], shown = 3): QuadrantTable {
  const companies = new Map<string, { row: PositionRow, weightPct: number }>()
  for (const row of rows) {
    const entry = companies.get(row.id) ?? { row, weightPct: 0 }
    entry.weightPct += row.weightPct ?? 0
    companies.set(row.id, entry)
  }
  const all = [...companies.values()].sort((a, b) => b.weightPct - a.weightPct)
  return {
    cells: QUADRANTS.map((quadrant) => {
      const inside = all.filter((entry) => entry.row.ai?.quadrant === quadrant)
      return {
        quadrant,
        companies: inside.length,
        weightPct: sum(inside.map((entry) => entry.weightPct)),
        names: inside.slice(0, shown).map((entry) => entry.row.name),
      }
    }),
    unclassified: all.filter((entry) => !entry.row.ai?.quadrant).length,
  }
}