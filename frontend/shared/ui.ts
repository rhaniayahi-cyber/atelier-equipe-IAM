// Small shared building blocks for the DigitalLens pages. Changes are coordinated by the Tech Lead.
import { escape } from "../format.ts"
import { defaultSource } from "./api.ts"
import type { Evidence, EvidenceOrigin, Pillar } from "./types.ts"
import { originOf } from "./validate.ts"

export const pillars: Pillar[] = ["thematicExposure", "digitalMaturity", "innovation", "financialStrength", "resilience"]

export const pillarLabels: Record<Pillar, string> = {
  thematicExposure: "Thematic exposure",
  digitalMaturity: "Digital maturity",
  innovation: "Innovation",
  financialStrength: "Financial strength",
  resilience: "Resilience",
}

export const heading = (title: string, subtitle = "") =>
  `<div class="heading"><div><h1>${escape(title)}</h1>${subtitle ? `<p>${escape(subtitle)}</p>` : ""}</div></div>`

// Demo mode of the site: the 3 real holdings (loadDigitalLens with source "holdings").
export const demoBanner = () =>
  '<p class="simulation-banner demo-banner" role="note"><strong>Demo</strong> — 3 holdings analysed with real evidence from their annual reports. The AI factor is simulated.</p>'

// Every page calls this banner. In Demo mode it shows the Demo banner; a simulated data set still carries
// the simulation notice (docs/data-contract.md). The pages keep the same call, so none of them changes.
export const simulationBanner = (simulated: boolean) => defaultSource() === "holdings" ? demoBanner()
  : simulated
    ? '<p class="simulation-banner" role="note"><strong>Simulation</strong> — fictional demo data. These are not real companies, positions or backtest results.</p>'
    : ""

export const underConstruction = (task: string, goal: string) => `
  <section class="construction" aria-label="Under construction">
    <p><strong>Under construction — task ${escape(task)}</strong></p>
    <p>${escape(goal)}</p>
  </section>`

// One line proving that the page receives its data.
export const dataCheck = (text: string) =>
  `<p class="data-check"><span aria-hidden="true">✓</span> Data check: ${escape(text)}</p>`

export function renderError(content: HTMLElement, error: unknown, retry: () => void) {
  content.innerHTML = '<h1>Data unavailable</h1><p role="alert"></p><button type="button" class="primary">Retry</button>'
  content.querySelector("p")!.textContent = error instanceof Error ? error.message : String(error)
  content.querySelector("button")!.addEventListener("click", retry)
}

// Badge for a company whose evidence is simulated (lens.hasSimulatedData(id)). Never on real collected data.
export const simulatedDataBadge = () =>
  '<span class="data-badge" title="Values drawn for demonstration, not taken from a company disclosure">Simulated data</span>'

// Origin of one evidence record, to print next to it: simulated values are always named as such.
const originLabels: Record<EvidenceOrigin, string> = {
  simulated: "Simulated — not a real company disclosure",
  dataset: "Dataset value (data/research/universe.csv)",
  real: "Company document",
}
export const evidenceOrigin = (evidence: Evidence) => originLabels[originOf(evidence)]
