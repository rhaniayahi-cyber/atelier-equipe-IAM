import "./research.css"
import { escape } from "../format.ts"
import { companyHref } from "../routes.ts"
import { loadDigitalLens } from "../shared/api.ts"
import { dataCheck, heading, simulationBanner, underConstruction } from "../shared/ui.ts"

// Placeholder page created in task A1. Content to be built in task B3.
export async function renderCompanies(content: HTMLElement) {
  const lens = await loadDigitalLens()
  const companies = lens.getCompanies()
  content.innerHTML = `
    ${heading("Companies", "Search and filter the companies assessed by DigitalLens.")}
    ${simulationBanner(lens.simulated)}
    ${underConstruction("B3", "Search by name, ticker or activity, and filters by pocket, pillar, status and data availability.")}
    ${dataCheck(`${companies.length} companies loaded from api/digitallens.json.`)}
    <ul class="company-list">
      ${companies.map((company) => `<li><a href="${companyHref(company.issuerId)}">${escape(company.name)}</a> <span class="ticker">${escape(company.issuerId)}</span></li>`).join("")}
    </ul>`
}
