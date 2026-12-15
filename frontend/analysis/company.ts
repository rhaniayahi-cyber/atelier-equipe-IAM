import "./analysis.css"
import { escape } from "../format.ts"
import { loadDigitalLens } from "../shared/api.ts"
import { dataCheck, heading, simulatedDataBadge, simulationBanner, underConstruction } from "../shared/ui.ts"

// Placeholder page created in task A1. Content to be built in task D1.
export async function renderCompany(content: HTMLElement, issuerId: string) {
  const lens = await loadDigitalLens()
  const company = lens.getCompany(issuerId)
  if (!company) {
    content.innerHTML = `
      ${heading("Company not found")}
      <p class="muted">No company has the identifier “${escape(issuerId)}”.</p>
      <p><a class="button" href="#companies">Back to companies</a></p>`
    return
  }
  const score = lens.getCurrentScore(issuerId)
  const evaluation = !score ? "no evaluation yet"
    : score.status === "missingEvidence" ? "score suspended (missing evidence)"
    : score.globalScore === null ? "score pending"
    : `${score.globalScore} / 100`
  content.innerHTML = `
    <a class="back" href="#companies">← Companies</a>
    ${heading(company.name, [company.issuerId, company.sector].filter(Boolean).join(" · "))}
    ${simulationBanner(lens.simulated)}
    ${lens.hasSimulatedData(issuerId) ? `<p>${simulatedDataBadge()}</p>` : ""}
    ${underConstruction("D1", "Company sheet with stars for each pillar, justifications and the evidence behind every score.")}
    ${dataCheck(`${lens.getIndicators(issuerId).length} indicators, ${lens.getEvidence(issuerId).length} evidence documents, current evaluation: ${evaluation}.`)}`
  return company.name
}
