import type { AiProfile, DigitalLensSnapshot, NewsItem, PillarWeights } from "./types.ts"
import {
  originOf, validateAi, validateDemo, validateJournal, validateMacro, validateNews, validatePortfolio, validateWeights,
} from "./validate.ts"

// portfolio: the real IAM portfolio (default on the site).
// holdings: the real portfolio filtered on the 3 holdings analysed with real evidence (Demo mode of the site).
// demo: the 4 fictional companies DEMO_A to DEMO_D, kept for the tests only. override: revision of that fictional set.
export type Source = "portfolio" | "holdings" | "demo" | "override"
const files = {
  portfolio: "digitallens-portfolio.json", holdings: "digitallens-portfolio.json",
  demo: "digitallens.json", override: "digitallens-override.json",
}

// Demo mode: Schneider Electric, Prysmian and Quanta Services, with their real scores, evidence and weights.
export const DEMO_HOLDINGS = ["SU.PA", "PRY.MI", "PWR"] as const

// Data set chosen with the "Portfolio | Demo" switch of the top bar, remembered by the browser.
// Outside a browser (Node tests) there is no switch: the demo stays the default so tests keep a fixed data set.
export type Mode = "portfolio" | "demo"
const modeKey = "digitallens.mode"
const browser = typeof window !== "undefined"
let current: Mode | null = null

export function getMode(): Mode {
  if (current) return current
  if (!browser) return "demo"
  try {
    return localStorage.getItem(modeKey) === "demo" ? "demo" : "portfolio"
  } catch {
    return "portfolio"
  }
}

// Data set loaded by default. In the browser, Demo shows the 3 real holdings; the fictional set is never
// shown on the site. Outside a browser (Node tests) the default stays the fictional set, a fixed reference.
export function defaultSource(): Source {
  if (getMode() === "portfolio") return "portfolio"
  return browser ? "holdings" : "demo"
}

export function setMode(mode: Mode) {
  try {
    localStorage.setItem(modeKey, mode)
  } catch {
    // Private browsing without storage: the choice lasts until the page is reloaded.
  }
  current = mode
}
const cache = new Map<string, Promise<unknown>>()

// Le cache conserve aussi les requêtes en cours. Un échec autorise une nouvelle tentative.
// decode lit la réponse : JSON validé pour DigitalLens, texte CSV pour le backtest.
async function read<T>(file: string, decode: (response: Response) => Promise<T>): Promise<T> {
  const url = new URL("api/" + file, document.baseURI).href
  let pending = cache.get(url)
  if (!pending) {
    pending = fetch(url).then(async response => {
      if (!response.ok) throw new Error("HTTP " + response.status)
      return decode(response)
    }).catch(error => {
      cache.delete(url)
      throw new Error("DigitalLens — impossible de charger " + file + " (" + error.message + ")")
    })
    cache.set(url, pending)
  }
  return structuredClone(await pending as T)
}

export function loadReferenceWeights(): Promise<PillarWeights> {
  return read("pillar-weights.json", async response => validateWeights(await response.json()))
}

// Keeps only the records of the given companies. Nothing is recalculated and weights are not rescaled:
// each position keeps its real weight in the fund.
export function filterHoldings(data: DigitalLensSnapshot, ids: readonly string[]): DigitalLensSnapshot {
  const keep = new Set(ids)
  const mine = <T extends { issuerId: string }>(items: T[]) => items.filter(item => keep.has(item.issuerId))
  const scores = mine(data.scores)
  const evaluations = new Set(scores.map(score => score.evaluationId))
  return {
    simulated: data.simulated,
    companies: mine(data.companies),
    positions: mine(data.positions),
    indicators: mine(data.indicators),
    evidence: mine(data.evidence),
    scores,
    overrides: mine(data.overrides),
    scenarios: data.scenarios.map(s => ({ ...s, results: s.results.filter(r => evaluations.has(r.evaluationId)) })),
  }
}

export async function loadSnapshot(source: Source = defaultSource()): Promise<DigitalLensSnapshot> {
  const data = await read(files[source], async response => {
    const value = await response.json()
    return source === "portfolio" || source === "holdings" ? validatePortfolio(value) : validateDemo(value, source === "override")
  })
  return source === "holdings" ? filterHoldings(data, DEMO_HOLDINGS) : data
}

// Chaque appel reçoit sa propre copie, sans nouvelle requête pour la même source.
export async function loadDigitalLens(source: Source = defaultSource()) {
  const data = await loadSnapshot(source)
  const history = (issuerId: string) => data.scores
    .filter(score => score.issuerId === issuerId)
    .sort((a, b) => b.evaluatedAt.localeCompare(a.evaluatedAt))

  return {
    simulated: data.simulated,
    // True in Demo mode: the 3 holdings with real evidence, filtered from the real portfolio.
    demo: source === "holdings",
    getCompanies: () => data.companies,
    getCompany: (id: string) => data.companies.find(c => c.issuerId === id) ?? null,
    getPositions: () => data.positions,
    getIndicators: (id: string) => data.indicators.filter(i => i.issuerId === id),
    getEvidence: (id: string) => data.evidence.filter(e => e.issuerId === id),
    // True when at least one evidence record of the company is simulated (sourceType "simulated"):
    // the page then shows the "Simulated data" badge. Real collected data never carry it.
    hasSimulatedData: (id: string) => data.evidence.some(e => e.issuerId === id && originOf(e) === "simulated"),
    getCurrentScore: (id: string) => history(id)[0] ?? null,
    getScoreHistory: history,
    getScenarios: () => data.scenarios,
    getOverrides: (id?: string) => data.overrides.filter(e => id === undefined || e.issuerId === id),
  }
}

// Taux de la BCE enregistrés par l'agent Macro (backend/macro.py) : le site lit le fichier, sans appeler la BCE.
export function loadMacro() {
  return read("digitallens-macro.json", async response => validateMacro(await response.json()))
}

// Score IA, facteur IA et rendement attendu des entreprises du portefeuille réel (backend/ai_profile.py).
// Les valeurs sont lues telles quelles, jamais recalculées dans le navigateur.
export async function loadAi() {
  const data = await read("digitallens-ai.json", async response => validateAi(await response.json()))
  const byId = new Map(data.profiles.map(p => [p.issuerId, p]))
  return {
    model: data.model,
    riskFree: data.riskFree,
    getProfiles: () => data.profiles,
    getAiProfile: (id: string): AiProfile | null => byId.get(id) ?? null,
  }
}

// Actualités enregistrées par l'agent News (backend/news.py) : le site lit le fichier, sans appeler les flux.
export function loadNews() {
  return read("digitallens-news.json", async response => validateNews(await response.json()))
}

const newest = (a: NewsItem, b: NewsItem) => b.publishedAt.localeCompare(a.publishedAt)

// Actualités d'une entreprise, la plus récente d'abord (flux RSS puis universe.csv, triés par date).
// Fonction commune : le Dashboard l'utilise, la fiche entreprise peut l'utiliser telle quelle.
export async function getNews(issuerId: string): Promise<NewsItem[]> {
  return (await loadNews()).items.filter(item => item.issuerId === issuerId).sort(newest)
}

// Les n actualités les plus récentes parmi plusieurs entreprises.
export async function getLatestNews(issuerIds: string[], count: number): Promise<NewsItem[]> {
  const wanted = new Set(issuerIds)
  return (await loadNews()).items.filter(item => wanted.has(item.issuerId)).sort(newest).slice(0, count)
}

// Dernier rapport de chaque agent (backend/agents.py), pour la page « AI Agents ».
export function loadAgents() {
  return read("digitallens-agents.json", async response => validateJournal(await response.json()))
}

// Résultats validés du backtest, en lecture seule (liste fixée dans backend/backtest.py).
// Ils ne servent à aucun calcul DigitalLens, et aucun score DigitalLens ne les modifie.
export const BACKTEST_FILES = [
  "nav_monthly.csv",
  "key_metrics.csv",
  "period_returns.csv",
  "calendar_returns.csv",
  "drawdown_monthly.csv",
  "hedge_monthly.csv",
  "pocket_weights_2026-11.csv",
  "country_weights_2026-11.csv",
  "positions_2026-11.csv",
  "stress_tests.csv",
  "stress_hypothetical.csv",
] as const
export type BacktestFile = typeof BACKTEST_FILES[number]

// Découpe un CSV en lignes et colonnes, sans conversion : chaque cellule reste du texte.
// Gère les guillemets ("Astera Labs, Inc.") et les guillemets doublés ; ignore les lignes vides.
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { cell += '"'; i++ }
      else if (char === '"') quoted = false
      else cell += char
    } else if (char === '"') quoted = true
    else if (char === ",") { row.push(cell); cell = "" }
    else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++
      row.push(cell); cell = ""
      if (row.some(Boolean)) rows.push(row)
      row = []
    } else cell += char
  }
  row.push(cell)
  if (row.some(Boolean)) rows.push(row)
  return rows
}

// Première ligne = en-tête. Chaque appel reçoit sa propre copie.
export function loadBacktestFile(name: BacktestFile): Promise<string[][]> {
  return read("backtest/" + name, async response => parseCsv(await response.text()))
}
