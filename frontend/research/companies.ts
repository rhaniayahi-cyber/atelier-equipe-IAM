import "./research.css"
import { escape, quantity } from "../format.ts"
import { companyHref } from "../routes.ts"
import { loadDigitalLens } from "../shared/api.ts"
import { heading, pillarLabels, simulatedDataBadge, simulationBanner } from "../shared/ui.ts"
import {
  AVAILABILITIES, buildRows, filterRows, NO_FILTER, PILLARS, POCKETS, STATUSES,
  type CompanyRow, type DataAvailability, type Filters, type RowStatus,
} from "./filters.ts"

// Companies page: search and filters on the companies assessed by DigitalLens (task B3).

const statusLabels: Record<RowStatus, string> = {
  evaluated: "Evaluated",
  suspended: "Suspended",
  pending: "Pending",
  notEvaluated: "Not evaluated",
}

const dataLabels: Record<DataAvailability, string> = {
  complete: "Complete data",
  missing: "Missing data",
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

const options = (all: string, values: readonly string[], text: (value: string) => string) =>
  `<option value="all">${escape(all)}</option>${values.map((value) =>
    `<option value="${escape(value)}">${escape(text(value))}</option>`).join("")}`

// Score out of 100, or the reason why there is none. A missing score is never shown as 0.
function scoreCell(row: CompanyRow) {
  if (row.score !== null) return `${quantity(row.score)}<span class="out-of">/100</span>`
  if (row.status === "suspended") return '<span class="status status-suspended">suspended</span>'
  return `<span class="status">${escape(statusLabels[row.status].toLowerCase())}</span>`
}

function rowHtml(row: CompanyRow, simulatedData: boolean) {
  const gaps = row.missingPillars.map((pillar) => pillarLabels[pillar]).join(", ")
  const details = [row.ticker, row.activity].filter((text) => text).map((text) => escape(text!)).join(" · ")
  return `
    <tr>
      <th scope="row"><a class="issuer-link" href="${companyHref(row.id)}">${escape(row.name)}</a>
        ${simulatedData ? simulatedDataBadge() : ""}
        ${details ? `<small class="ticker">${details}</small>` : ""}</th>
      <td>${row.pocket ? escape(capitalize(row.pocket)) : "—"}</td>
      <td class="number">${quantity(row.weightPct, "%")}</td>
      <td class="number">${scoreCell(row)}</td>
      <td><span class="status status-${row.status}">${escape(statusLabels[row.status])}</span></td>
      <td class="number">${quantity(row.coveragePct, "%")}${gaps ? `<small class="gaps">Missing: ${escape(gaps)}</small>` : ""}</td>
    </tr>`
}

export async function renderCompanies(content: HTMLElement) {
  const lens = await loadDigitalLens()
  const rows = buildRows(lens)
  content.innerHTML = `
    ${heading("Companies", `${rows.length} companies assessed by DigitalLens.`)}
    ${simulationBanner(lens.simulated)}
    <section aria-labelledby="companies-results">
      <form class="filters" role="search" aria-label="Filter companies">
        <label>Search<input id="company-search" type="search" placeholder="Name, ticker or activity" autocomplete="off"></label>
        <label>Pocket<select id="company-pocket">${options("All pockets", POCKETS, capitalize)}</select></label>
        <label>Pillar<select id="company-pillar">${options("All pillars", PILLARS, (p) => pillarLabels[p as keyof typeof pillarLabels])}</select></label>
        <label>Status<select id="company-status">${options("All statuses", STATUSES, (s) => statusLabels[s as RowStatus])}</select></label>
        <label>Data<select id="company-data">${options("All data", AVAILABILITIES, (d) => dataLabels[d as DataAvailability])}</select></label>
      </form>
      <p id="companies-results" class="result-count" aria-live="polite"></p>
      <div class="table-scroll" tabindex="0" role="region" aria-label="Companies">
        <table>
          <thead><tr><th scope="col">Company</th><th scope="col">Pocket</th><th class="number" scope="col">Weight</th>
            <th class="number" scope="col">Score</th><th scope="col">Status</th><th class="number" scope="col">Coverage</th></tr></thead>
          <tbody></tbody>
        </table>
      </div>
    </section>`

  const form = content.querySelector<HTMLFormElement>("form")!
  const field = <T extends HTMLElement>(id: string) => content.querySelector<T>(`#${id}`)!
  const search = field<HTMLInputElement>("company-search")
  const selects = {
    pocket: field<HTMLSelectElement>("company-pocket"),
    pillar: field<HTMLSelectElement>("company-pillar"),
    status: field<HTMLSelectElement>("company-status"),
    data: field<HTMLSelectElement>("company-data"),
  }
  const body = content.querySelector("tbody")!
  const count = field<HTMLParagraphElement>("companies-results")

  const update = () => {
    const filters: Filters = {
      ...NO_FILTER,
      query: search.value,
      pocket: selects.pocket.value as Filters["pocket"],
      pillar: selects.pillar.value as Filters["pillar"],
      status: selects.status.value as Filters["status"],
      data: selects.data.value as Filters["data"],
    }
    const shown = filterRows(rows, filters)
    body.innerHTML = shown.length
      ? shown.map((row) => rowHtml(row, lens.hasSimulatedData(row.id))).join("")
      : '<tr><td class="empty" colspan="6">No results</td></tr>'
    count.textContent = filters.pillar === "all"
      ? `${shown.length} of ${rows.length} companies`
      : `${shown.length} of ${rows.length} companies · status and data filters apply to ${pillarLabels[filters.pillar]}`
  }

  form.addEventListener("submit", (event) => event.preventDefault())
  search.addEventListener("input", update)
  for (const select of Object.values(selects)) select.addEventListener("change", update)
  update()
}
