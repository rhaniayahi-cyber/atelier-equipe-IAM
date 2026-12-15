// Small shared building blocks for the DigitalLens pages. Changes are coordinated by the Tech Lead.
import { escape } from "../format.ts"
import type { Pillar } from "./types.ts"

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

// Required on screen whenever the data set is simulated (docs/data-contract.md).
export const simulationBanner = (simulated: boolean) => simulated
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
