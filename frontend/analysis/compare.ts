import "./analysis.css"
import { escape } from "../format.ts"
import { compareHref } from "../routes.ts"
import { loadDigitalLens } from "../shared/api.ts"
import { dataCheck, heading, simulationBanner, underConstruction } from "../shared/ui.ts"

// Placeholder page created in task A1. Content to be built in task D2.
export async function renderCompare(content: HTMLElement, ids: string[]) {
  const lens = await loadDigitalLens()
  const companies = lens.getCompanies()
  const chosen = ids.map((id) => lens.getCompany(id))
  const missing = ids.filter((_, index) => !chosen[index])

  if (missing.length) {
    content.innerHTML = `
      ${heading("Company not found")}
      <p class="muted">No company has the identifier “${escape(missing[0]!)}”.</p>
      <p><a class="button" href="#compare">Choose two companies</a></p>`
    return
  }

  if (ids.length < 2) {
    const options = (selected?: string) => companies.map((company) =>
      `<option value="${escape(company.issuerId)}"${company.issuerId === selected ? " selected" : ""}>${escape(company.name)}</option>`).join("")
    content.innerHTML = `
      ${heading("Compare", "Choose two companies to compare their pillar profiles.")}
      ${simulationBanner(lens.simulated)}
      <form class="compare-form">
        <label>First company<select name="first">${options(ids[0] ?? companies[0]?.issuerId)}</select></label>
        <label>Second company<select name="second">${options(companies.find((company) => company.issuerId !== (ids[0] ?? companies[0]?.issuerId))?.issuerId)}</select></label>
        <button type="submit">Compare</button>
        <p class="compare-message" role="alert"></p>
      </form>
      ${dataCheck(`${companies.length} companies available for comparison.`)}`
    const form = content.querySelector<HTMLFormElement>(".compare-form")!
    form.addEventListener("submit", (event) => {
      event.preventDefault()
      const first = form.elements.namedItem("first") as HTMLSelectElement
      const second = form.elements.namedItem("second") as HTMLSelectElement
      if (first.value === second.value) {
        form.querySelector(".compare-message")!.textContent = "Choose two different companies."
        return
      }
      location.hash = compareHref(first.value, second.value)
    })
    return
  }

  const [first, second] = chosen as [NonNullable<typeof chosen[0]>, NonNullable<typeof chosen[0]>]
  const score = (id: string) => {
    const current = lens.getCurrentScore(id)
    return current?.globalScore === null || !current ? "suspended or pending" : `${current.globalScore} / 100`
  }
  content.innerHTML = `
    <a class="back" href="${compareHref(first.issuerId)}">← Change selection</a>
    ${heading("Compare", `${first.name} vs ${second.name}`)}
    ${simulationBanner(lens.simulated)}
    ${underConstruction("D2", "Overlaid five-pillar radar charts and a table of the differences by pillar, in stars and points.")}
    ${dataCheck(`${first.name}: ${score(first.issuerId)} · ${second.name}: ${score(second.issuerId)}.`)}`
  return `${first.name} vs ${second.name}`
}
