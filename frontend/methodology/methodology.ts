import "./methodology.css"
import { quantity } from "../format.ts"
import { loadReferenceWeights } from "../shared/api.ts"
import { dataCheck, heading, pillarLabels, pillars, underConstruction } from "../shared/ui.ts"

// Placeholder page created in task A1. Content to be built in tasks C1 and C3.
export async function renderMethodology(content: HTMLElement) {
  const weights = await loadReferenceWeights()
  content.innerHTML = `
    ${heading("Methodology", "How DigitalLens rates the five pillars and weights them into a score out of 100.")}
    ${underConstruction("C3", "Scoring scales, the justification of the weights and a sensitivity simulator that never changes the official configuration.")}
    ${dataCheck("official weights loaded from api/pillar-weights.json.")}
    <dl class="weights">
      ${pillars.map((pillar) => `<div><dt>${pillarLabels[pillar]}</dt><dd class="number">${quantity(weights[pillar], "%")}</dd></div>`).join("")}
    </dl>`
}
