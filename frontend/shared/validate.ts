import type {
  AgentJournal, AiSnapshot, NewsSnapshot, DigitalLensSnapshot, Evidence, EvidenceOrigin, MacroRate, MacroSnapshot, Pillar, PillarWeights,
} from "./types.ts"

const pillars: Pillar[] = ["thematicExposure", "digitalMaturity", "innovation", "financialStrength", "resilience"]
const text = (x: unknown) => typeof x === "string" && x.trim().length > 0
const pct = (x: number | null) => x !== null && Number.isFinite(x) && x >= 0 && x <= 100
const stars = (x: number | null) => x === null || (Number.isInteger(x) && x >= 1 && x <= 5)

function check(ok: unknown, detail: string): asserts ok {
  if (!ok) throw new Error("Données invalides — " + detail)
}

// Origin of an evidence record (rule 9 of the contract), and the tag its justification must start with.
export const originOf = (e: Evidence): EvidenceOrigin =>
  e.sourceType === "simulated" ? "simulated" : e.sourceType === "dataset" ? "dataset" : "real"
// "[simulated]" is reserved to simulated records ("[reported]" also marks values published in real documents).
const originTags: Record<EvidenceOrigin, string> = { real: "", dataset: "[reported]", simulated: "[simulated]" }

export function validateWeights(value: unknown): PillarWeights {
  const weights = value as PillarWeights
  check(weights && Object.keys(weights).length === pillars.length && pillars.every(p => pct(weights[p]))
    && Math.abs(pillars.reduce((sum, p) => sum + weights[p], 0) - 100) < 1e-9, "pondérations")
  return weights
}

function index<T>(rows: T[], key: (row: T) => string, name: string) {
  check(Array.isArray(rows), name + " : liste absente")
  const map = new Map<string, T>()
  for (const row of rows) {
    const id = key(row)
    check(text(id) && !map.has(id), name + " : identifiant absent ou répété")
    map.set(id, row)
  }
  return map
}

// Contrôles à la réception, y compris si un hébergement statique renvoie le mauvais JSON.
export function validateDemo(value: unknown, variant: boolean): DigitalLensSnapshot {
  const data = value as DigitalLensSnapshot
  check(data?.simulated === true, "simulation attendue")
  const companies = index(data.companies, c => c.issuerId, "entreprises")
  const positions = index(data.positions, p => p.issuerId, "positions")
  const indicators = index(data.indicators, i => i.indicatorId, "indicateurs")
  const evidence = index(data.evidence, e => e.evidenceId, "preuves")
  const scores = index(data.scores, s => s.evaluationId, "évaluations")
  const overrides = index(data.overrides, e => e.overrideId, "révisions")
  index(data.scenarios, s => s.scenarioId, "scénarios")
  const ids = variant ? ["DEMO_A"] : ["DEMO_A", "DEMO_B", "DEMO_C", "DEMO_D"]
  check(ids.length === companies.size && ids.length === positions.size && !!overrides.size === variant,
    "jeu de démonstration inattendu")
  for (const id of ids) {
    const c = companies.get(id)
    const p = positions.get(id)
    check(c && text(c.name) && [c.ticker, c.isin, c.country, c.sector, c.currency, c.description]
      .every(v => v === null || text(v)), id)
    check(p?.simulated === true && p.inPortfolio === true && pct(p.weightPct) && p.weightPct !== 0
      && p.momentumRank === null && text(p.portfolioDate) && (p.eligible === null || typeof p.eligible === "boolean")
      && p.pocket && ["core", "satellite", "startup"].includes(p.pocket), "position " + id)
    check(data.scores.some(s => s.issuerId === id), "évaluation absente pour " + id)
  }
  for (const i of indicators.values()) {
    check(companies.has(i.issuerId) && pillars.includes(i.pillar) && text(i.metric) && text(i.unit)
      && (i.period === null || text(i.period)) && Array.isArray(i.evidenceIds)
      && i.evidenceIds.every(ref => evidence.get(ref)?.indicatorId === i.indicatorId)
      && (i.availability === "available" ? text(i.value) || Number.isFinite(i.value)
        : ["missing", "notApplicable"].includes(i.availability) && i.value === null), i.indicatorId)
  }
  for (const e of evidence.values()) {
    const i = e.indicatorId === null ? null : indicators.get(e.indicatorId)
    check(e.sourceType === "simulated" && e.url === null && companies.has(e.issuerId)
      && pillars.includes(e.pillar) && text(e.documentName) && text(e.author) && text(e.justification)
      && text(e.collectedOn) && (e.publishedOn === null || text(e.publishedOn))
      && (e.page === null || Number.isInteger(e.page))
      && (i === null || (i && i.issuerId === e.issuerId && i.pillar === e.pillar
        && i.evidenceIds.includes(e.evidenceId))), e.evidenceId)
  }
  const dates = new Set<string>()
  for (const s of scores.values()) {
    const key = s.issuerId + "/" + s.evaluatedAt
    check(companies.has(s.issuerId) && !dates.has(key) && typeof s.evaluatedAt === "string"
      && Number.isFinite(Date.parse(s.evaluatedAt)) && new Date(s.evaluatedAt).toISOString() === s.evaluatedAt.replace("Z", ".000Z")
      && (s.coveragePct === null || pct(s.coveragePct)) && s.pillars && Object.keys(s.pillars).length === 5, key)
    dates.add(key)
    const states = new Set<string>()
    for (const p of pillars) {
      const row = s.pillars[p]
      const rated = row?.status === "evaluated"
      check(row && ["evaluated", "pending", "missingEvidence"].includes(row.status)
        && stars(row.initialStars) && stars(row.effectiveStars) && pct(row.weightPct)
        && text(row.justification) && Array.isArray(row.evidenceIds)
        && row.evidenceIds.every(ref => {
          const e = evidence.get(ref)
          return e?.issuerId === s.issuerId && e.pillar === p
        }) && (row.overrideId === null ? row.initialStars === row.effectiveStars : overrides.has(row.overrideId))
        && (rated ? row.effectiveStars !== null && pct(row.contributionPoints) && row.evidenceIds.length > 0
          : row.effectiveStars === null && row.contributionPoints === null), key + " / " + p)
      states.add(row.status)
    }
    const status = states.has("missingEvidence") ? "missingEvidence" : states.has("pending") ? "pending" : "evaluated"
    check(s.status === status && (status === "evaluated" ? pct(s.globalScore) : s.globalScore === null), key)
  }
  for (const e of overrides.values()) {
    const old = scores.get(e.previousEvaluationId)
    const next = scores.get(e.newEvaluationId)
    check(old && next && old.issuerId === e.issuerId && next.issuerId === e.issuerId
      && old.evaluatedAt < next.evaluatedAt && text(e.author) && text(e.createdAt) && text(e.justification)
      && old.globalScore === e.previousGlobalScore && next.globalScore === e.newGlobalScore
      && old.pillars[e.pillar]?.effectiveStars === e.previousStars && e.newStars !== null
      && next.pillars[e.pillar].effectiveStars === e.newStars && next.pillars[e.pillar].overrideId === e.overrideId
      && next.pillars[e.pillar].evidenceIds.includes(e.newEvidenceId), e.overrideId)
  }
  for (const scenario of data.scenarios) {
    validateWeights(scenario.weightsPct)
    check(text(scenario.name), scenario.scenarioId)
    for (const [id, r] of index(scenario.results, r => r.evaluationId, scenario.scenarioId)) {
      const score = scores.get(id)
      check(score && (score.globalScore === null ? r.simulatedScore === null && r.deltaPoints === null
        : pct(r.simulatedScore) && Number.isFinite(r.deltaPoints)), scenario.scenarioId)
    }
  }
  return data
}

// Real IAM portfolio (api/digitallens-portfolio.json, built by backend/portfolio.py).
// Real companies: simulated = false. Positions are unique per company, date and pocket.
// A score is a number only when the evaluation is "evaluated"; otherwise it stays null, never 0.
export function validatePortfolio(value: unknown): DigitalLensSnapshot {
  const data = value as DigitalLensSnapshot
  check(data?.simulated === false, "portefeuille réel attendu")
  const companies = index(data.companies, c => c.issuerId, "entreprises")
  index(data.positions, p => `${p.issuerId}/${p.portfolioDate}/${p.pocket}`, "positions")
  const indicators = index(data.indicators, i => i.indicatorId, "indicateurs")
  index(data.evidence, e => e.evidenceId, "preuves")
  index(data.scores, s => s.evaluationId, "évaluations")
  check(Array.isArray(data.overrides) && Array.isArray(data.scenarios), "listes absentes")
  for (const c of companies.values()) {
    check(text(c.name) && [c.ticker, c.isin, c.country, c.sector, c.currency, c.description]
      .every(v => v === null || text(v)), "entreprise " + c.issuerId)
  }
  for (const p of data.positions) {
    check(companies.has(p.issuerId) && p.simulated === false && typeof p.inPortfolio === "boolean"
      && pct(p.weightPct) && p.weightPct !== 0 && text(p.portfolioDate)
      && (p.momentumRank === null || (Number.isInteger(p.momentumRank) && p.momentumRank >= 1))
      && (p.eligible === null || typeof p.eligible === "boolean")
      && p.pocket !== null && ["core", "satellite", "startup"].includes(p.pocket), "position " + p.issuerId)
  }
  for (const i of indicators.values()) check(companies.has(i.issuerId) && pillars.includes(i.pillar), i.indicatorId)
  // Mixed set (rule 9): simulated stays false because every evidence record states its origin.
  for (const e of data.evidence) {
    const origin = originOf(e)
    check(companies.has(e.issuerId) && text(e.sourceType) && text(e.justification)
      && e.justification.startsWith(originTags[origin])
      && (origin === "simulated") === e.justification.startsWith(originTags.simulated), "origine de la preuve " + e.evidenceId)
  }
  for (const s of data.scores) {
    check(companies.has(s.issuerId) && ["evaluated", "pending", "missingEvidence"].includes(s.status)
      && (s.status === "evaluated" ? pct(s.globalScore) : s.globalScore === null)
      && pillars.every(p => s.pillars?.[p] && stars(s.pillars[p].effectiveStars)), s.evaluationId)
  }
  return data
}

// ECB rates saved by the Macro agent (backend/macro.py). An empty list means unavailable, never 0.
const isoDate = (x: unknown) => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x)
const finite = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x)
const rate = (r: MacroRate) => text(r?.seriesKey) && text(r.name) && finite(r.valuePct) && r.valuePct >= -2
  && r.valuePct <= 20 && isoDate(r.observedOn) && text(r.url)

export function validateMacro(value: unknown): MacroSnapshot {
  const data = value as MacroSnapshot
  check(data && text(data.source) && text(data.riskFreeSeries) && data.simulated === false
    && Array.isArray(data.rates) && data.rates.every(rate), "taux BCE")
  check(data.rates.length === 0 || (text(data.retrievedAt)
    && data.rates.some(r => r.seriesKey === data.riskFreeSeries)), "taux BCE : €STR ou date de collecte")
  return data
}

const origins = [null, "real", "simulated"]
const quadrants = [null, "opportunity", "pricedIn", "bubbleRisk", "outsideTheme"]

// AI score, AI factor and expected return (backend/ai_profile.py). A missing value stays null, never 0.
export function validateAi(value: unknown): AiSnapshot {
  const data = value as AiSnapshot
  check(data?.simulated === false && data.model && Array.isArray(data.profiles)
    && (data.riskFree === null || rate(data.riskFree)), "profils IA")
  index(data.profiles, p => p.issuerId, "profils IA")
  for (const p of data.profiles) {
    check((p.aiScore === null || (finite(p.aiScore) && p.aiScore >= 0 && p.aiScore <= 100))
      && (p.aiScore === null) === (p.aiScoreOrigin === null) && origins.includes(p.aiScoreOrigin)
      && (p.aiFactor === null || finite(p.aiFactor)) && origins.includes(p.aiFactorOrigin)
      && (p.expectedReturnPct === null || (finite(p.expectedReturnPct) && data.riskFree !== null))
      && (p.expectedReturnPct === null) === (p.expectedReturnOrigin === null) && origins.includes(p.expectedReturnOrigin)
      && Number.isInteger(p.aiScoreComponents) && typeof p.aiScorePartial === "boolean"
      && Array.isArray(p.returnScenarios) && quadrants.includes(p.quadrant), "profil IA " + p.issuerId)
  }
  return data
}

const instant = (x: unknown) => typeof x === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(x)
const webLink = (x: unknown) => typeof x === "string" && /^https?:\/\//.test(x)

// News saved by the News agent (backend/news.py): title, date, source and link only.
export function validateNews(value: unknown): NewsSnapshot {
  const data = value as NewsSnapshot
  check(data?.simulated === false && Array.isArray(data.sources) && Array.isArray(data.items)
    && (data.items.length === 0 || instant(data.retrievedAt)), "actualités")
  for (const item of data.items) {
    check(text(item.issuerId) && text(item.title) && text(item.source) && webLink(item.url)
      && instant(item.publishedAt) && ["rss", "universe"].includes(item.feed)
      && Object.keys(item).length === 6, "actualité " + item.issuerId)
  }
  return data
}

// Last report of each agent (backend/agents.py).
export function validateJournal(value: unknown): AgentJournal {
  const data = value as AgentJournal
  check(Array.isArray(data?.reports), "journal des agents")
  index(data.reports, r => r.agentId, "journal des agents")
  for (const r of data.reports) {
    check(["macro", "ai", "news"].includes(r.agentId) && text(r.name) && ["live", "simulation"].includes(r.mode)
      && instant(r.ranAt) && ["ok", "failed"].includes(r.status) && Array.isArray(r.sources)
      && Number.isInteger(r.results) && r.results >= 0 && Array.isArray(r.feeds) && typeof r.message === "string"
      && (r.status === "ok" || r.results === 0), "rapport d'agent " + r.agentId)
  }
  return data
}
