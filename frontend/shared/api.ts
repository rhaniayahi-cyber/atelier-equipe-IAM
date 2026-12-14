import type { DigitalLensSnapshot, PillarWeights } from "./types.ts"
import { validateDemo, validateWeights } from "./validate.ts"

type Source = "demo" | "override"
const files = { demo: "digitallens.json", override: "digitallens-override.json" }
const cache = new Map<string, Promise<unknown>>()

// Le cache conserve aussi les requêtes en cours. Un échec autorise une nouvelle tentative.
async function read<T>(file: string, validate: (value: unknown) => T): Promise<T> {
  const url = new URL("api/" + file, document.baseURI).href
  let pending = cache.get(url)
  if (!pending) {
    pending = fetch(url).then(async response => {
      if (!response.ok) throw new Error("HTTP " + response.status)
      return validate(await response.json())
    }).catch(error => {
      cache.delete(url)
      throw new Error("DigitalLens — impossible de charger " + file + " (" + error.message + ")")
    })
    cache.set(url, pending)
  }
  return structuredClone(await pending as T)
}

export function loadReferenceWeights(): Promise<PillarWeights> {
  return read("pillar-weights.json", validateWeights)
}

export function loadSnapshot(source: Source = "demo"): Promise<DigitalLensSnapshot> {
  return read(files[source], value => validateDemo(value, source === "override"))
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
