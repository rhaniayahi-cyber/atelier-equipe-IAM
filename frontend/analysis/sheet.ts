// Data of the company sheet (task D1). Pure functions only: no DOM and no CSS import, so Node can test this
// file (test/company-sheet.mjs). Stars, points and scores come from backend/scoring.py, never recalculated here.
import type { CompanyScore, Evidence, EvidenceOrigin, Indicator, Pillar, PillarScore } from "../shared/types.ts"
import { pillarLabels, pillars } from "../shared/ui.ts"
import { originOf } from "../shared/validate.ts"

// Checklist questions of docs/methodology.md, sections 4.4 to 4.6, in their official order.
const questions: Partial<Record<Pillar, Record<string, string>>> = {
  resilience: {
    res_q1_no_client_10pct: "No dominant customer (none at 10% of revenue or more)",
    res_q2_no_region_50pct: "No dominant region (largest region under 50% of revenue)",
    res_q3_multi_suppliers: "Diversified suppliers",
    res_q4_backlog_1y: "Strong order backlog (backlog ÷ annual revenue ≥ 1)",
    res_q5_commodity_hedge: "Protection against commodity prices",
  },
  innovation: {
    inn_q1_rd_ge_4pct: "R&D effort (R&D ÷ revenue ≥ 4%)",
    inn_q2_new_products: "New products in the last two financial years",
    inn_q3_new_product_sales: "Sales of new products disclosed",
    inn_q4_patents_partners: "Documented patents or partnerships",
    inn_q5_invest_future: "Investment in the future, announced and funded",
  },
  digitalMaturity: {
    dig_q1_ai_production: "AI in production (actual use described)",
    dig_q2_measured_gain: "Measured result (quantified gain disclosed)",
    dig_q3_automated_ops: "Operations automated at scale",
    dig_q4_sells_digital: "Sells software or digital services",
    dig_q5_in_strategy: "Digital is part of the strategy, with targets",
  },
}

const metricNames: Record<string, string> = {
  thematic_revenue_share: "Share of revenue linked to the theme",
  operating_margin: "Operating margin",
  net_debt_to_ebitda: "Net debt / EBITDA",
  roic: "ROIC (return on invested capital)",
  free_cash_flow: "Free cash flow",
  rd_to_revenue: "R&D ÷ revenue",
  capex_to_revenue: "Capex ÷ revenue",
  patent_count: "Number of patents",
  top_customer_share: "Share of the largest customer",
  us_revenue_share: "Share of revenue in the United States",
  ai_mention_count: "AI mentions in the report",
  ai_mentions_per_10k_words: "Density of AI mentions",
  digital_revenue_share: "Share of digital revenue",
}

export function metricName(metric: string) {
  const region = metric.match(/^revenue_by_region\.(.+)$/)?.[1]
  if (region) return `Revenue by region: ${region.replaceAll("_", " ")}`
  return metricNames[metric] ?? metric
}

export type SheetRow = {
  name: string
  // null: the indicator is not in the data at all.
  indicator: Indicator | null
  evidence: Evidence[]
  // The scoring engine used this observation: its evidence is listed in the pillar score.
  used: boolean
}

export type PillarSheet = {
  pillar: Pillar
  name: string
  score: PillarScore
  // Checklist pillars only: the five questions and the number of answers behind the stars.
  questions: SheetRow[]
  answers: number
  // Figures outside the checklist, then pillar evidence attached to no indicator (universe.csv).
  figures: SheetRow[]
  otherEvidence: Evidence[]
  justification: string
  // At least one evidence record used for the stars is simulated.
  simulated: boolean
}

// The scoring engine writes its justifications in French. The sheet is in English: its fixed sentences are
// translated and question codes become the text of the question. Figures and stars are kept as written.
const sentences: [RegExp, string][] = [
  [/(\d+) réponses sur (\d+) : (\d+) oui, (\d+) non\./, "$1 of $2 answers: $3 yes, $4 no."],
  [/Sans réponse : /, "Unanswered: "],
  [/Au moins (\d+) réponses sont nécessaires\./, "At least $1 answers are needed."],
  [/Part du CA liée au thème non disponible ou sans preuve\./, "Share of revenue linked to the theme not available or without evidence."],
  [/Part du CA liée au thème : /, "Share of revenue linked to the theme: "],
  [/Donnée absente \((.+?)\) : /, "Missing figure ($1): "],
  [/Marge opérationnelle/i, "Operating margin"],
  [/dette nette \/ EBITDA/, "net debt / EBITDA"],
  [/Source : /, "Source: "],
  [/rapport annuel/, "annual report"],
  [/données simulées/, "simulated data"],
  [/ %/g, "%"],
]
const inEnglish = (text: string, labels: Record<string, string>) =>
  Object.entries(labels).reduce((result, [code, name]) => result.replace(code, `“${name}”`),
    sentences.reduce((result, [french, english]) => result.replace(french, english), text))

// "No" established by an absence (docs/methodology.md, section 4.3): the justification starts with
// "[reported] <section> was examined". Returns the section, null for any other answer.
export function examinedSection(row: SheetRow) {
  if (row.indicator?.value !== "no") return null
  for (const proof of row.evidence) {
    const section = proof.justification.match(/^\[reported\] (.+?),? was examined\b/)?.[1]
    if (section) return section
  }
  return null
}

export function pillarSheets(score: CompanyScore, indicators: Indicator[], evidence: Evidence[]): PillarSheet[] {
  const byId = new Map(evidence.map((proof) => [proof.evidenceId, proof]))
  const proofs = (ids: string[]) => ids.flatMap((id) => byId.get(id) ?? [])
  return pillars.map((pillar) => {
    const result = score.pillars[pillar]
    const usedIds = new Set(result.evidenceIds)
    const mine = indicators.filter((item) => item.pillar === pillar)
    const row = (name: string, indicator: Indicator | null): SheetRow => ({
      name, indicator, evidence: proofs(indicator?.evidenceIds ?? []),
      used: indicator?.availability === "available" && indicator.evidenceIds.some((id) => usedIds.has(id)),
    })
    const labels = questions[pillar] ?? {}
    const asked = mine.some((item) => item.metric in labels)
      ? Object.entries(labels).map(([metric, name]) => row(name, mine.find((item) => item.metric === metric) ?? null)) : []
    const figures = mine.filter((item) => !(item.metric in labels)).map((item) => row(metricName(item.metric), item))
    const attached = new Set(mine.flatMap((item) => item.evidenceIds))
    const simulated = proofs(result.evidenceIds).some((proof) => originOf(proof) === "simulated")
    return {
      pillar, name: pillarLabels[pillar], score: result, questions: asked,
      answers: asked.filter((item) => item.used).length,
      figures: figures.sort((a, b) => Number(b.used) - Number(a.used)),
      otherEvidence: proofs(result.evidenceIds).filter((proof) => !attached.has(proof.evidenceId)),
      justification: inEnglish(result.justification, labels),
      simulated,
    }
  })
}

export type MissingProof = { pillar: string, reason: string, items: string[] }

// What blocks a suspended score: the pillars without stars, the reason given by the engine and the empty items.
export function missingProofs(sheets: PillarSheet[]): MissingProof[] {
  return sheets.filter((sheet) => sheet.score.status === "missingEvidence").map((sheet) => ({
    pillar: sheet.name,
    reason: sheet.justification,
    // Checklist: the unanswered questions. Otherwise the empty figures among those the score needs.
    items: (sheet.questions.length ? sheet.questions
      : sheet.figures.filter((row) => row.indicator && REQUIRED.has(row.indicator.metric)))
      .filter((row) => !row.used).map((row) => row.name),
  }))
}
const REQUIRED = new Set(["thematic_revenue_share", "operating_margin", "net_debt_to_ebitda"])

export const originNames: Record<EvidenceOrigin, string> = {
  real: "Real", dataset: "Dataset", simulated: "Simulated",
}
