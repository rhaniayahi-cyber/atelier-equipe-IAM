// Contrat DigitalLens. Voir docs/data-contract.md.

export type Pillar = "thematicExposure" | "digitalMaturity" | "innovation" | "financialStrength" | "resilience"

export type Pocket = "core" | "satellite" | "startup"

export type Stars = 1 | 2 | 3 | 4 | 5

export type Availability = "available" | "missing" | "notApplicable"

export type EvaluationStatus = "evaluated" | "missingEvidence" | "pending"

export type Company = {
  issuerId: string
  name: string
  ticker: string | null
  isin: string | null
  country: string | null
  sector: string | null
  currency: string | null
  description: string | null
}

// Unique per (issuerId, portfolioDate, pocket): one company can be held in two pockets.
export type PortfolioPosition = {
  issuerId: string
  pocket: Pocket | null
  portfolioDate: string
  weightPct: number | null
  momentumRank: number | null
  inPortfolio: boolean
  eligible: boolean | null
  simulated: boolean
}

export type Indicator = {
  indicatorId: string
  issuerId: string
  pillar: Pillar
  metric: string
  value: number | string | null
  unit: string
  period: string | null
  evidenceIds: string[]
  availability: Availability
}

// Origin of an evidence record, read from its sourceType (rule 9 of docs/data-contract.md):
// "simulated" is simulated, "dataset" a value taken from a data set, any other value a real document.
export type EvidenceOrigin = "real" | "dataset" | "simulated"

export type Evidence = {
  evidenceId: string
  issuerId: string
  pillar: Pillar
  indicatorId: string | null
  documentName: string
  sourceType: string
  url: string | null
  page: number | null
  publishedOn: string | null
  collectedOn: string
  justification: string
  author: string
}

export type PillarScore = {
  initialStars: Stars | null
  effectiveStars: Stars | null
  weightPct: number
  contributionPoints: number | null
  justification: string
  evidenceIds: string[]
  status: EvaluationStatus
  overrideId: string | null
}

export type PillarScores = Record<Pillar, PillarScore>

export type CompanyScore = {
  evaluationId: string
  issuerId: string
  evaluatedAt: string
  pillars: PillarScores
  globalScore: number | null
  coveragePct: number | null
  status: EvaluationStatus
}

export type ExpertOverride = {
  overrideId: string
  issuerId: string
  pillar: Pillar
  previousEvaluationId: string
  newEvaluationId: string
  previousStars: Stars | null
  newStars: Stars
  justification: string
  newEvidenceId: string
  author: string
  createdAt: string
  previousGlobalScore: number | null
  newGlobalScore: number | null
}

export type SensitivityResult = {
  evaluationId: string
  simulatedScore: number | null
  deltaPoints: number | null
}

export type PillarWeights = Record<Pillar, number>

export type SensitivityScenario = {
  scenarioId: string
  name: string
  weightsPct: PillarWeights
  results: SensitivityResult[]
}

// simulated: false is allowed for a mixed set when every evidence record states its origin (rule 9).
export type DigitalLensSnapshot = {
  simulated: boolean
  companies: Company[]
  positions: PortfolioPosition[]
  indicators: Indicator[]
  evidence: Evidence[]
  scores: CompanyScore[]
  overrides: ExpertOverride[]
  scenarios: SensitivityScenario[]
}

// Macro agent, AI score and expected return (docs/ai-and-return.md). Files separate from the snapshot.
export type DataOrigin = "real" | "simulated"
export type Quadrant = "opportunity" | "pricedIn" | "bubbleRisk" | "outsideTheme"

export type MacroRate = {
  seriesKey: string
  name: string
  valuePct: number
  observedOn: string
  url: string
}

// Rates of the ECB saved by backend/macro.py. Empty rates: unavailable, never 0.
export type MacroSnapshot = {
  source: string
  retrievedAt: string | null
  riskFreeSeries: string
  rates: MacroRate[]
  simulated: boolean
}

export type AiScoreWeights = { adoption: number, discourse: number, researchAndDevelopment: number }

export type AiModel = {
  aiScoreWeights: AiScoreWeights
  discourseCapPer10kWords: number
  rdCapPct: number
  minAdoptionAnswers: number
  minComponents: number
  aiPremiumPct: number
  aiPremiumVariantsPct: number[]
  quadrantScore: number
  quadrantFactor: number
  basket: string[]
  riskFreeSeries: string
}

export type ReturnScenario = { premiumPct: number, expectedReturnPct: number | null }

export type AiProfile = {
  issuerId: string
  aiScore: number | null
  aiScoreComponents: number
  aiScorePartial: boolean
  aiScoreOrigin: DataOrigin | null
  aiScoreEvidenceIds: string[]
  aiScoreJustification: string
  aiFactor: number | null
  aiFactorOrigin: DataOrigin | null
  expectedReturnPct: number | null
  expectedReturnOrigin: DataOrigin | null
  returnScenarios: ReturnScenario[]
  quadrant: Quadrant | null
}

// Mixed set: simulated stays false, the origin is carried by each value (aiScoreOrigin…).
export type AiSnapshot = {
  simulated: boolean
  model: AiModel
  riskFree: MacroRate | null
  profiles: AiProfile[]
}

// News agent and agents journal (docs/agents.md). Files separate from the snapshot.
export type NewsFeed = "rss" | "universe"
export type NewsSource = { feed: NewsFeed, name: string, url: string }
// Title, date, source and link only: never the text of the article.
export type NewsItem = {
  issuerId: string
  title: string
  publishedAt: string
  source: string
  url: string
  feed: NewsFeed
}
export type NewsSnapshot = {
  retrievedAt: string | null
  sources: NewsSource[]
  items: NewsItem[]
  simulated: boolean
}

export type AgentId = "macro" | "ai" | "news"
export type AgentReport = {
  agentId: AgentId
  name: string
  mode: "live" | "simulation"
  ranAt: string
  status: "ok" | "failed"
  sources: string[]
  results: number
  resultLabel: string
  feeds: string[]
  message: string
}
export type AgentJournal = { reports: AgentReport[] }
