import type { DigitalLensSnapshot, PillarWeights } from "./types.ts"
import { validateDemo, validateWeights } from "./validate.ts"

type Source = "demo" | "override"
const files = { demo: "digitallens.json", override: "digitallens-override.json" }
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

export function loadSnapshot(source: Source = "demo"): Promise<DigitalLensSnapshot> {
  return read(files[source], async response => validateDemo(await response.json(), source === "override"))
}

// Chaque appel reçoit sa propre copie, sans nouvelle requête pour la même source.
export async function loadDigitalLens(source: Source = "demo") {
  const data = await loadSnapshot(source)
  const history = (issuerId: string) => data.scores
    .filter(score => score.issuerId === issuerId)
    .sort((a, b) => b.evaluatedAt.localeCompare(a.evaluatedAt))

  return {
    simulated: data.simulated,
    getCompanies: () => data.companies,
    getCompany: (id: string) => data.companies.find(c => c.issuerId === id) ?? null,
    getPositions: () => data.positions,
    getIndicators: (id: string) => data.indicators.filter(i => i.issuerId === id),
    getEvidence: (id: string) => data.evidence.filter(e => e.issuerId === id),
    getCurrentScore: (id: string) => history(id)[0] ?? null,
    getScoreHistory: history,
    getScenarios: () => data.scenarios,
    getOverrides: (id?: string) => data.overrides.filter(e => id === undefined || e.issuerId === id),
  }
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
