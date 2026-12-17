import "./analysis.css"
import { profile } from "../dashboard/metrics.ts"
import { escape, quantity } from "../format.ts"
import { companyHref, compareHref } from "../routes.ts"
import { loadDigitalLens } from "../shared/api.ts"
import { heading, simulationBanner } from "../shared/ui.ts"
import { compareSides, pairOf, summary, type Cell, type Comparison, type Side } from "./comparison.ts"
import { radarSvg } from "./radar.ts"
import { pillarSheets } from "./sheet.ts"
import { companyBadge, originBadge, starsHtml } from "./stars.ts"

// Comparison page (task D2): two companies, their radar and the gaps by pillar.
// The figures come from the scoring engine; the gaps from comparison.ts.

const swatch = '<span class="swatch" aria-hidden="true"></span>'
const signed = (value: number | null) => value === null ? "—" : quantity(value, "", true)

type Choice = { id: string, name: string, simulated: boolean }

// The company chosen in the other menu is disabled: a company is never compared with itself.
function menu(name: "first" | "second", label: string, choices: Choice[], selected: string, other: string) {
  const group = (title: string, items: Choice[]) => !items.length ? "" : `<optgroup label="${title}">${items.map(({ id, name }) =>
    `<option value="${escape(id)}"${id === selected ? " selected" : ""}${id === other && id !== selected ? " disabled" : ""}>${escape(name)}</option>`).join("")}</optgroup>`
  return `<label>${label}<select name="${name}">
    ${group("Real evidence", choices.filter((choice) => !choice.simulated))}
    ${group("Simulated data", choices.filter((choice) => choice.simulated))}</select></label>`
}

function companyCard(side: Side, key: "a" | "b") {
  const score = side.score?.globalScore ?? null
  const status = !side.score ? "Not evaluated" : side.score.status === "pending" ? "Pending" : "Missing evidence"
  return `
    <section class="panel compare-head compare-${key}">
      <h2>${swatch}${escape(side.name)} ${companyBadge(side.simulated)}</h2>
      ${score === null ? `<p class="compare-missing">${status}</p>`
        : `<p class="compare-score"><strong>${quantity(score)}</strong><span>/100</span></p><p class="compare-profile">${profile(score)}</p>`}
      ${side.simulated ? '<p class="muted">This score rests on simulated evidence.</p>' : ""}
      <p><a href="${companyHref(side.id)}">Open the company sheet</a></p>
    </section>`
}

const starsCell = (cell: Cell) => `<td>${starsHtml(cell.stars)}
  ${cell.questions ? `<small>based on ${cell.answers} of ${cell.questions} answers</small>` : ""}
  ${cell.simulated ? `<small>${originBadge("simulated")}</small>` : ""}</td>`

function gapTable(a: Side, b: Side, { rows, totalGap }: Comparison) {
  const names = `<th class="compare-a" scope="col">${swatch}${escape(a.name)}</th><th class="compare-b" scope="col">${swatch}${escape(b.name)}</th>`
  const points = (value: number | null) => `<td class="number">${quantity(value)}</td>`
  return `
    <div class="table-scroll" tabindex="0" role="region" aria-labelledby="gaps-title">
      <table class="gap-table">
        <thead>
          <tr><th scope="col" rowspan="2">Pillar</th><th class="group" scope="colgroup" colspan="3">Stars</th>
            <th class="group points-start" scope="colgroup" colspan="3">Points</th></tr>
          <tr>${names}<th class="number" scope="col">Gap</th>${names.replace('"compare-a"', '"compare-a points-head points-start"').replace('"compare-b"', '"compare-b points-head"')}<th class="number" scope="col">Gap</th></tr>
        </thead>
        <tbody>${rows.map((row) => `
          <tr><th scope="row">${escape(row.name)}</th>${starsCell(row.a)}${starsCell(row.b)}<td class="number gap">${signed(row.starsGap)}</td>
            ${points(row.a.points).replace("number", "number points-start")}${points(row.b.points)}<td class="number gap">${signed(row.pointsGap)}</td></tr>`).join("")}
        </tbody>
        <tfoot><tr><th scope="row">Total (global score)</th><td colspan="3"></td>
          ${points(a.score?.globalScore ?? null).replace("number", "number points-start")}${points(b.score?.globalScore ?? null)}<td class="number gap">${signed(totalGap)}</td></tr></tfoot>
      </table>
    </div>`
}

export async function renderCompare(content: HTMLElement, ids: string[]) {
  const lens = await loadDigitalLens()
  const unknown = ids.find((id) => !lens.getCompany(id))
  if (unknown !== undefined) {
    content.innerHTML = `
      ${heading("Company not found")}
      <p class="muted">No company has the identifier “${escape(unknown)}”${lens.demo ? " in Demo mode. Try the Portfolio mode at the top of the page" : ""}.</p>
      <p><a class="button" href="${compareHref()}">Choose two companies</a></p>`
    return
  }

  const isSimulated = (id: string) => lens.simulated || lens.hasSimulatedData(id)
  const choices = lens.getCompanies().map(({ issuerId, name }) => ({ id: issuerId, name, simulated: isSimulated(issuerId) }))
    .sort((x, y) => x.name.localeCompare(y.name, "en", { sensitivity: "base" }))
  const pair = pairOf(ids, choices.map((choice) => choice.id))
  const [first, second] = pair as [string, string]
  // The address always names the two companies shown, so it can be shared. No new step in the history.
  if (ids.length < 2 && location.hash === compareHref(...ids)) history.replaceState(null, "", compareHref(first, second))

  const side = (id: string): Side => {
    const score = lens.getCurrentScore(id)
    return {
      id, name: lens.getCompany(id)!.name, simulated: isSimulated(id), score,
      sheets: score ? pillarSheets(score, lens.getIndicators(id), lens.getEvidence(id)) : [],
    }
  }
  const [a, b] = [side(first), side(second)]
  const same = first === second
  const comparison = compareSides(a, b)
  content.innerHTML = `
    ${heading("Compare", "Two companies, pillar by pillar.")}
    ${simulationBanner(lens.simulated)}
    <form class="compare-form" aria-label="Companies to compare">
      ${menu("first", "First company", choices, first, second)}
      ${menu("second", "Second company", choices, second, first)}
    </form>
    ${same ? '<p class="compare-message" role="alert">Choose two different companies.</p>' : `
    <div class="compare-heads">${companyCard(a, "a")}${companyCard(b, "b")}</div>
    <p class="compare-summary">${escape(summary(a, b, comparison))}</p>
    <section class="panel compare-radar" aria-labelledby="radar-title">
      <h2 id="radar-title">Pillar profiles</h2>
      <ul class="radar-legend">${([[a, "a"], [b, "b"]] as const).map(([item, key]) =>
        `<li class="compare-${key}">${swatch}${escape(item.name)} ${item.simulated ? originBadge("simulated") : ""}</li>`).join("")}</ul>
      ${radarSvg(comparison.rows, [a.name, b.name])}
      <p class="compare-note">From 1 to 5 stars, outwards. A pillar with missing evidence has no mark: its outline stays open.</p>
    </section>
    <section class="panel" aria-labelledby="gaps-title">
      <h2 id="gaps-title">Gaps by pillar</h2>
      ${gapTable(a, b, comparison)}
      <p class="compare-note">Gap: ${escape(a.name)} minus ${escape(b.name)} · Points: weight × stars ÷ 5 · “—”: evidence is missing, not a gap of 0.</p>
    </section>`}`

  const form = content.querySelector<HTMLFormElement>(".compare-form")!
  const select = (name: string) => form.elements.namedItem(name) as HTMLSelectElement
  form.addEventListener("submit", (event) => event.preventDefault())
  form.addEventListener("change", (event) => {
    refocus = (event.target as HTMLSelectElement).name
    location.hash = compareHref(select("first").value, select("second").value)
  })
  if (refocus) {
    // The page is drawn again after a choice: the keyboard stays on the menu just used.
    const name = refocus
    refocus = null
    requestAnimationFrame(() => select(name).focus({ preventScroll: true }))
  }
  return same ? "Compare" : `${a.name} vs ${b.name}`
}
let refocus: string | null = null
