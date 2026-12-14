import type { WorkshopSnapshot } from "../types.ts"
import { change, countryName, escape, label, quantity } from "../format.ts"
import { connectTable, issuerLink } from "../view.ts"

const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("en-GB")

export function renderResearch(content: HTMLElement, data: WorkshopSnapshot) {
  const sectors = [...new Set(data.issuers.flatMap((issuer) => issuer.sector ?? []))].sort()
  const countries = [...new Set(data.issuers.flatMap((issuer) => issuer.country ?? []))]
    .sort((a, b) => countryName(a).localeCompare(countryName(b), "en-GB"))
  content.innerHTML = `
    <div class="heading"><div><h1 id="universe-title">Research</h1><p>${data.issuers.length} issuers · Financial Modeling Prep</p></div></div>
    <section aria-labelledby="universe-title">
      <div class="filters">
        <label>Issuer<input id="search" type="search" placeholder="Name, ticker or ISIN" autocomplete="off"></label>
        <label>Sector<select id="sector"><option value="">All sectors</option>${sectors.map((sector) => `<option value="${escape(sector)}">${escape(sector)}</option>`).join("")}</select></label>
        <label>Country<select id="country"><option value="">All countries</option>${countries.map((country) => `<option value="${escape(country)}">${escape(countryName(country))}</option>`).join("")}</select></label>
      </div>
      <div class="table-scroll" tabindex="0" role="region" aria-label="Research universe">
        <table><thead><tr><th scope="col">Issuer</th><th scope="col">Sector</th><th class="number" scope="col">Price</th><th class="number" scope="col">1Y return</th><th class="number" scope="col">vs benchmark</th><th class="number" scope="col">Benchmark weight</th></tr></thead><tbody></tbody></table>
      </div>
      <div class="pagination"></div>
    </section>`
  const search = content.querySelector<HTMLInputElement>("#search")!
  const sectorFilter = content.querySelector<HTMLSelectElement>("#sector")!
  const countryFilter = content.querySelector<HTMLSelectElement>("#country")!
  const update = connectTable(content, () => {
    const query = fold(search.value.trim())
    return data.issuers.filter((issuer) =>
      (!sectorFilter.value || issuer.sector === sectorFilter.value)
      && (!countryFilter.value || issuer.country === countryFilter.value)
      && fold(`${issuer.name} ${issuer.id} ${issuer.isin ?? ""}`).includes(query))
  }, (issuer) => `
    <tr><th scope="row">${issuerLink(issuer.id, issuer.name)}<small class="ticker">${escape(issuer.id)}</small></th>
    <td>${label(issuer.sector)}</td><td class="number">${quantity(issuer.close, issuer.currency ?? "")}</td>
    <td class="number">${change(issuer.return1y)}</td><td class="number">${change(issuer.vsBenchmark, "pts")}</td>
    <td class="number">${quantity(issuer.benchmarkWeight, "%")}</td></tr>`, 6)
  search.addEventListener("input", update)
  sectorFilter.addEventListener("change", update)
  countryFilter.addEventListener("change", update)
}
