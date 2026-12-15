// Rows and filters of the Companies page (task B3). Pure functions only: no DOM and no CSS import,
// so Node can test this file (test/companies.mjs).
import type { Company, CompanyScore, EvaluationStatus, Indicator, Pillar, Pocket, PortfolioPosition } from "../shared/types.ts"

export const PILLARS: Pillar[] = ["thematicExposure", "digitalMaturity", "innovation", "financialStrength", "resilience"]
export const POCKETS: Pocket[] = ["core", "satellite", "startup"]

// "suspended" is the on-screen name of missingEvidence; "notEvaluated" means no score at all.
export type RowStatus = "evaluated" | "suspended" | "pending" | "notEvaluated"
export const STATUSES: RowStatus[] = ["evaluated", "suspended", "pending", "notEvaluated"]

export type DataAvailability = "complete" | "missing"
export const AVAILABILITIES: DataAvailability[] = ["complete", "missing"]

export type CompanyRow = {
  id: string
  name: string
  ticker: string | null
  activity: string
  pocket: Pocket | null
  weightPct: number | null
  score: number | null
  coveragePct: number | null
  status: RowStatus
  pillarStatus: Record<Pillar, RowStatus>
  // Pillars with at least one indicator whose availability is "missing" (notApplicable is not a gap).
  missingPillars: Pillar[]
}

export type Filters = {
  query: string
  pocket: Pocket | "all"
  pillar: Pillar | "all"
  status: RowStatus | "all"
  data: DataAvailability | "all"
}

export const NO_FILTER: Filters = { query: "", pocket: "all", pillar: "all", status: "all", data: "all" }

// Read-only access the rows need; loadDigitalLens() provides it.
export type CompanySource = {
  getCompanies(): Company[]
  getPositions(): PortfolioPosition[]
  getCurrentScore(id: string): CompanyScore | null
  getIndicators(id: string): Indicator[]
}

const rowStatus = (status: EvaluationStatus | null): RowStatus =>
  status === null ? "notEvaluated" : status === "missingEvidence" ? "suspended" : status

export function buildRows(source: CompanySource): CompanyRow[] {
  const positions = new Map(source.getPositions().map((position) => [position.issuerId, position]))
  return source.getCompanies().map((company) => {
    const score = source.getCurrentScore(company.issuerId)
    const position = positions.get(company.issuerId)
    const indicators = source.getIndicators(company.issuerId)
    return {
      id: company.issuerId,
      name: company.name,
      ticker: company.ticker,
      activity: [company.sector, company.description].filter(Boolean).join(" · "),
      pocket: position?.pocket ?? null,
      weightPct: position?.weightPct ?? null,
      score: score?.globalScore ?? null,
      coveragePct: score?.coveragePct ?? null,
      status: rowStatus(score?.status ?? null),
      pillarStatus: Object.fromEntries(PILLARS.map((pillar) =>
        [pillar, rowStatus(score ? score.pillars[pillar].status : null)])) as Record<Pillar, RowStatus>,
      missingPillars: PILLARS.filter((pillar) =>
        indicators.some((item) => item.pillar === pillar && item.availability === "missing")),
    }
  })
}

// Lower case without accents, as in the kit Research page: "equipements" finds "Équipements".
const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("en-GB")

// Case-insensitive search on name, ticker, identifier and activity (sector and description).
// Every word of the query must appear somewhere.
export function matchesQuery(row: CompanyRow, query: string): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean)
  const haystack = fold([row.name, row.ticker ?? "", row.id, row.activity].join(" "))
  return words.every((word) => haystack.includes(word))
}

// When a pillar is chosen, the status and data filters apply to that pillar; otherwise to the whole company.
export function filterRows(rows: CompanyRow[], filters: Filters): CompanyRow[] {
  return rows.filter((row) => {
    if (!matchesQuery(row, filters.query)) return false
    if (filters.pocket !== "all" && row.pocket !== filters.pocket) return false
    const status = filters.pillar === "all" ? row.status : row.pillarStatus[filters.pillar]
    if (filters.status !== "all" && status !== filters.status) return false
    const missing = filters.pillar === "all" ? row.missingPillars.length > 0 : row.missingPillars.includes(filters.pillar)
    if (filters.data === "complete" && missing) return false
    if (filters.data === "missing" && !missing) return false
    return true
  })
}
