import "./methodology.css"
import { LOW_EXPOSURE_MAX_STARS } from "../dashboard/metrics.ts"
import { escape, quantity } from "../format.ts"
import { companyHref } from "../routes.ts"
import { DEMO_HOLDINGS, loadDigitalLens, loadReferenceWeights } from "../shared/api.ts"
import { EXPECTED_PROOFS } from "../shared/display.ts"
import type { CompanyScore, Pillar, PillarWeights } from "../shared/types.ts"
import { heading, pillarLabels, pillars, simulatedDataBadge } from "../shared/ui.ts"
import {
  checklists, DEBT_BOUNDS, EXPOSURE_BOUNDS, intervals, limits, MARGIN_BOUNDS, MIN_ANSWERS, pillarTexts, profileBands,
} from "./scales.ts"
import {
  compareWeights, presets, profileChanges, starsOf, totalWeight, weightsProblem, type Candidate, type Outcome, type SensitivityRow,
} from "./sensitivity.ts"

// Methodology page: the rules of docs/methodology.md and the sensitivity simulator (task C3).
// Official weights come from the configuration and official scores from backend/scoring.py.

const EXAMPLE = "SU.PA"

const table = (label: string, head: string[], rows: string, kind = "") => `
  <div class="table-scroll" tabindex="0" role="region" aria-label="${escape(label)}">
    <table class="${kind}">
      <thead><tr>${head.map((cell) => `<th scope="col">${cell}</th>`).join("")}</tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`

const pillarsSection = (weights: PillarWeights) => `
  <section class="panel" aria-labelledby="pillars-title">
    <h2 id="pillars-title">Five pillars</h2>
    ${table("Five pillars", ["Pillar", "Weight", "Method", "Why this weight"], pillars.map((pillar) => `
      <tr><th scope="row">${pillarLabels[pillar]}<small>${pillarTexts[pillar].question}</small></th>
        <td class="weight">${quantity(weights[pillar], "%")}</td><td>${pillarTexts[pillar].method}</td>
        <td>${pillarTexts[pillar].why}</td></tr>`).join(""))}
    <p class="note">Official weights, read from config/pillar-weights.json. Total: ${quantity(totalWeight(weights), "%")}.</p>
  </section>`

function formulaSection(name: string, score: CompanyScore | null) {
  const example = score && score.globalScore !== null ? `
    <p>Example: <a href="${companyHref(EXAMPLE)}">${escape(name)}</a>, real evidence.</p>
    ${table("Worked example", ["Pillar", "Weight × stars ÷ 5", "Points"], `${pillars.map((pillar) => {
      const { weightPct, effectiveStars, contributionPoints } = score.pillars[pillar]
      return `<tr><th scope="row">${pillarLabels[pillar]}</th><td>${quantity(weightPct)} × ${effectiveStars} ÷ 5</td><td>${quantity(contributionPoints)}</td></tr>`
    }).join("")}<tr class="total"><th scope="row">Global score</th><td></td><td>${quantity(score.globalScore)}/100</td></tr>`)}` : ""
  return `
    <section class="panel" aria-labelledby="formula-title">
      <h2 id="formula-title">Formula</h2>
      <p class="formula">points = weight × stars ÷ 5</p>
      <p>The global score is the sum of the five pillars, from 20 to 100. Neither the points nor the score are rounded.</p>
      ${example}
    </section>`
}

const starHeads = ["1 ★", "2 ★", "3 ★", "4 ★", "5 ★"]
const scaleRow = (name: string, cells: string[]) =>
  `<tr><th scope="row">${name}</th>${cells.map((cell) => `<td>${escape(cell)}</td>`).join("")}</tr>`

const scalesSection = () => `
  <section class="panel" aria-labelledby="scales-title">
    <h2 id="scales-title">Scales</h2>
    ${table("Scales of thematic exposure and financial strength", ["Indicator", ...starHeads],
      scaleRow("Thematic exposure<small>share of revenue</small>", intervals(EXPOSURE_BOUNDS, "%"))
      + scaleRow("Operating margin<small>financial strength</small>", intervals(MARGIN_BOUNDS, "%"))
      + scaleRow("Net debt ÷ EBITDA<small>financial strength</small>", intervals(DEBT_BOUNDS, "×").reverse()))}
    <ul class="rules">
      <li>The lower bound is always included.</li>
      <li><strong>Thematic exposure</strong> counts power grids, cables and transformers, power supply of data centres, electrification and
        electrical automation. Power generation (gas turbines, wind turbines) is excluded.</li>
      <li><strong>Financial strength</strong> is the average of the two ratings. Net cash earns 5 stars for debt; negative EBITDA earns 1.</li>
    </ul>
    <h3>Checklists</h3>
    <p>Stars = 5 × number of “yes” ÷ number of answers, rounded, with a minimum of 1.</p>
    <div class="checklists">
      ${(Object.entries(checklists) as [Pillar, Record<string, [string, string]>][]).map(([pillar, questions]) => `
        <div><h4>${pillarLabels[pillar]}</h4>
          <ol>${Object.values(questions).map(([question, yesIf]) => `<li><strong>${escape(question)}</strong> ${escape(yesIf)}</li>`).join("")}</ol></div>`).join("")}
    </div>
  </section>`

const rulesSection = () => `
  <section class="panel" aria-labelledby="rules-title">
    <h2 id="rules-title">Rules</h2>
    <dl class="rule-list">
      <div><dt>Missing evidence</dt><dd>Without its share of thematic revenue, its operating margin or its net debt ÷ EBITDA, a company has no
        global score: the site shows “Missing evidence”, never 0.</dd></div>
      <div><dt>At least ${MIN_ANSWERS} answers out of 5</dt><dd>Below ${MIN_ANSWERS} answers, a checklist pillar has no stars and the global score is suspended.
        An unanswered question is not a “no” and does not count.</dd></div>
      <div><dt>“No — not reported in &lt;section&gt;”</dt><dd>A “no” is accepted when the document contains the section where the information should be
        and it is not there. The justification then starts with [reported] and names the section. Otherwise the question stays unanswered.</dd></div>
      <div><dt>Rounding</dt><dd>Stars are rounded half up: 4.5 gives 5.</dd></div>
      <div><dt>Coverage</dt><dd>Evidence found ÷ ${EXPECTED_PROOFS} expected: exposure, margin, debt and the 15 checklist questions. Proposed convention, still to be confirmed.</dd></div>
      <div><dt>Low thematic exposure</dt><dd>Alert shown at ${LOW_EXPOSURE_MAX_STARS} stars or fewer for thematic exposure, whatever the global score.</dd></div>
    </dl>
    <h3>Score profiles</h3>
    ${table("Score profiles", ["Score", "Profile"], profileBands.map(([from, to, name]) =>
      `<tr><th scope="row">${to === 100 ? `${from} to 100` : `${from} to < ${to}`}</th><td>${name}</td></tr>`).join(""), "profiles")}
    <p class="note">A profile is not a recommendation to buy or sell, and no score changes the backtest.</p>
  </section>`

const simulatorSection = (reference: PillarWeights) => `
  <section class="panel simulator" aria-labelledby="simulator-title">
    <h2 id="simulator-title">Sensitivity simulator</h2>
    <p>Change the weights and see whether the conclusions hold. The official configuration and scores never change.</p>
    <form>
      <div class="presets" role="group" aria-label="Scenarios">
        ${presets(reference).map(({ name, weights }) => `<button type="button" data-preset="${name}">${name}
          <small>${pillars.map((pillar) => weights[pillar]).join(" / ")}</small></button>`).join("")}
        <button type="reset">Reset</button>
      </div>
      <div class="sliders">
        ${pillars.map((pillar) => `
          <div class="slider"><label for="weight-${pillar}">${pillarLabels[pillar]}</label>
            <input type="range" min="0" max="100" step="1" data-range="${pillar}" aria-label="${pillarLabels[pillar]}, slider">
            <span><input id="weight-${pillar}" type="number" min="0" max="100" step="any" inputmode="decimal" data-weight="${pillar}"> %</span></div>`).join("")}
      </div>
      <p class="weights-message" role="status"></p>
    </form>
    <div class="results"></div>
  </section>`

const scoreText = (value: number | null) => value === null ? "Missing evidence" : quantity(value)
const move = (before: string, after: string, changed: boolean) =>
  changed ? `${before} → <strong>${after}</strong> <span class="changed">changed</span>` : after
const rankText = (outcome: Outcome) => outcome.rank === null ? "—" : `#${outcome.rank}`

function resultsHtml(rows: SensitivityRow[], portfolio: SensitivityRow[]) {
  const changes = profileChanges(portfolio)
  const changed = portfolio.filter((row) => row.profileChanged)
  const line = (label: string, group: typeof changes.real) => `
    <tr><th scope="row">${label}</th><td><strong>${group.up + group.down}</strong> of ${group.companies}</td><td>${group.up}</td><td>${group.down}</td></tr>`
  return `
    <h3>Companies with real evidence</h3>
    ${table("Scores with the chosen weights", ["Company", "Official score", "Score with these weights", "Change", "Rank", "Profile"],
      [...rows].sort((a, b) => (a.simulated.rank ?? Infinity) - (b.simulated.rank ?? Infinity)).map((row) => `
        <tr><th scope="row"><a class="issuer-link" href="${companyHref(row.id)}">${escape(row.name)}</a></th>
          <td>${scoreText(row.reference.score)}</td><td class="new-score">${scoreText(row.simulated.score)}</td>
          <td>${row.deltaPoints === null ? "—" : `${quantity(row.deltaPoints, "", true)} ${Math.abs(row.deltaPoints) === 1 ? "pt" : "pts"}`}</td>
          <td>${move(rankText(row.reference), rankText(row.simulated), row.rankChanged)}</td>
          <td>${move(row.reference.profile ?? "—", row.simulated.profile ?? "—", row.profileChanged)}</td></tr>`).join(""))}
    <p class="note">Rank among these ${rows.length} companies. Equal scores share a rank.</p>
    <h3>Full portfolio: companies that change profile</h3>
    ${table("Profile changes in the full portfolio", ["Evidence", "Change profile", "Higher profile", "Lower profile"],
      line("Real", changes.real) + line(simulatedDataBadge(), changes.simulated), "changes")}
    ${changed.length ? `<details><summary>See the ${changed.length} compan${changed.length === 1 ? "y" : "ies"}</summary>
      <ul>${changed.map((row) => `<li><a href="${companyHref(row.id)}">${escape(row.name)}</a> ${row.simulatedData ? simulatedDataBadge() : ""}
        ${quantity(row.reference.score)} → ${quantity(row.simulated.score)}, ${row.reference.profile} → ${row.simulated.profile}</li>`).join("")}</ul></details>` : ""}`
}

function startSimulator(content: HTMLElement, reference: PillarWeights, candidates: Candidate[]) {
  const section = content.querySelector<HTMLElement>(".simulator")!
  const form = section.querySelector("form")!
  const message = section.querySelector<HTMLElement>(".weights-message")!
  const results = section.querySelector<HTMLElement>(".results")!
  const field = (kind: "range" | "weight", pillar: Pillar) => form.querySelector<HTMLInputElement>(`[data-${kind}="${pillar}"]`)!
  const buttons = [...form.querySelectorAll<HTMLButtonElement>("[data-preset]")]
  const scenarios = presets(reference)
  const real = candidates.filter((candidate) => (DEMO_HOLDINGS as readonly string[]).includes(candidate.id))

  const update = () => {
    // An empty field is not a 0.
    const weights = Object.fromEntries(pillars.map((pillar) => {
      const { value } = field("weight", pillar)
      return [pillar, value.trim() === "" ? NaN : Number(value)]
    })) as PillarWeights
    for (const button of buttons) {
      const scenario = scenarios.find(({ name }) => name === button.dataset.preset)!
      button.setAttribute("aria-pressed", String(pillars.every((pillar) => scenario.weights[pillar] === weights[pillar])))
    }
    const problem = weightsProblem(weights)
    message.textContent = problem ?? "Total: 100%."
    message.classList.toggle("weights-error", problem !== null)
    results.innerHTML = problem ? "" : resultsHtml(
      compareWeights(real, reference, weights), compareWeights(candidates, reference, weights))
  }
  const show = (weights: PillarWeights) => {
    for (const pillar of pillars) field("range", pillar).value = field("weight", pillar).value = String(weights[pillar])
    update()
  }

  form.addEventListener("submit", (event) => event.preventDefault())
  form.addEventListener("reset", (event) => { event.preventDefault(); show(reference) })
  for (const button of buttons) {
    button.addEventListener("click", () => show(scenarios.find(({ name }) => name === button.dataset.preset)!.weights))
  }
  for (const pillar of pillars) {
    const [range, weight] = [field("range", pillar), field("weight", pillar)]
    range.addEventListener("input", () => { weight.value = range.value; update() })
    weight.addEventListener("input", () => { range.value = weight.value || "0"; update() })
  }
  show(reference)
}

export async function renderMethodology(content: HTMLElement) {
  // Always the full portfolio, even in Demo mode: the simulator counts every company of the fund.
  const [weights, lens] = await Promise.all([loadReferenceWeights(), loadDigitalLens("portfolio")])
  const candidates: Candidate[] = lens.getCompanies().flatMap(({ issuerId, name }) => {
    const score = lens.getCurrentScore(issuerId)
    return score ? [{ id: issuerId, name, stars: starsOf(score), simulatedData: lens.hasSimulatedData(issuerId) }] : []
  })
  content.innerHTML = `
    ${heading("Methodology", "The score checks whether a position fits the “age of electricity” thesis. It documents the portfolio; it does not select the stocks.")}
    <div class="methodology">
      ${pillarsSection(weights)}
      ${formulaSection(lens.getCompany(EXAMPLE)?.name ?? EXAMPLE, lens.getCurrentScore(EXAMPLE))}
      ${scalesSection()}
      ${rulesSection()}
      ${simulatorSection(weights)}
      <section class="panel" aria-labelledby="limits-title">
        <h2 id="limits-title">Limits</h2>
        <ul class="rules">${limits.map((limit) => `<li>${escape(limit)}</li>`).join("")}</ul>
      </section>
    </div>`
  startSimulator(content, weights, candidates)
}
