import "./dashboard.css"
import { loadDigitalLens } from "../shared/api.ts"
import { dataCheck, heading, simulationBanner, underConstruction } from "../shared/ui.ts"

// Placeholder page created in task A1. Content to be built in task A2.
export async function renderDashboard(content: HTMLElement) {
  const lens = await loadDigitalLens()
  const positions = lens.getPositions()
  const evaluated = lens.getCompanies().filter((company) => lens.getCurrentScore(company.issuerId)).length
  content.innerHTML = `
    ${heading("Dashboard", "Portfolio view of the electrification fund through the DigitalLens pillars.")}
    ${simulationBanner(lens.simulated)}
    ${underConstruction("A2", "Pockets against their Core, Satellite and Startup targets, position weights, momentum rank, evaluation coverage and thematic alerts.")}
    ${dataCheck(`${positions.length} positions and ${evaluated} company evaluations loaded from api/digitallens.json.`)}`
}
