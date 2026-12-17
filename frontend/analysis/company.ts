import "./analysis.css"
import { LOW_EXPOSURE_MAX_STARS, profile } from "../dashboard/metrics.ts"
import { date, escape, quantity, webUrl } from "../format.ts"
import {
  aiFactorText, aiMissingReason, aiScoreSource, aiScoreText, expectedReturnText, returnRangeText,
} from "../shared/ai.ts"
import { loadAi, loadDigitalLens } from "../shared/api.ts"
import { coverageText } from "../shared/display.ts"
import type { AiProfile, CompanyScore, DataOrigin, Evidence, Indicator, Stars } from "../shared/types.ts"
import { evidenceOrigin, heading, simulationBanner } from "../shared/ui.ts"
import { originOf } from "../shared/validate.ts"
import { examinedSection, missingProofs, originNames, pillarSheets, type PillarSheet, type SheetRow } from "./sheet.ts"

// Company sheet (task D1): score, five pillars and the evidence behind each answer.
// Every figure is read from the scoring engine and the AI profiles, never recalculated here.

const units: Record<string, string> = {
  "x": "×", "count": "", "count per 10,000 words": "per 10,000 words",
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

const originBadge = (origin: keyof typeof originNames, title = "") =>
  `<span class="origin origin-${origin}"${title ? ` title="${escape(title)}"` : ""}>${originNames[origin]}</span>`

const starsHtml = (stars: Stars | null) => stars === null
  ? '<span class="status status-missing">Missing evidence</span>'
  : `<span class="stars" role="img" aria-label="${stars} out of 5 stars">${
    [1, 2, 3, 4, 5].map((i) => `<span class="star${i > stars ? " star-off" : ""}" style="--i: ${i}">${i > stars ? "☆" : "★"}</span>`).join("")}</span>`

function valueHtml(row: SheetRow) {
  const indicator: Indicator | null = row.indicator
  if (indicator?.availability === "notApplicable") return '<span class="answer">Not applicable</span>'
  if (!indicator || indicator.value === null) {
    return `<span class="answer">${!indicator || indicator.unit === "text" ? "Unanswered" : "Not available"}</span>`
  }
  if (indicator.value === "yes") return '<span class="answer answer-yes">Yes</span>'
  if (indicator.value === "no") {
    const section = examinedSection(row)
    return `<span class="answer answer-no">No${section ? ` — not reported in ${escape(section)}` : ""}</span>`
  }
  if (typeof indicator.value === "string") return escape(indicator.value)
  if (indicator.unit === "% of revenue") return `${quantity(indicator.value, "%")} of revenue`
  return quantity(indicator.value, units[indicator.unit] ?? indicator.unit)
}

// Document, page, date, link and origin. Without a public link the document name is plain text.
function evidenceHtml(proof: Evidence) {
  const url = webUrl(proof.url)
  const name = escape(proof.documentName)
  const details = [
    proof.page === null ? "page not specified" : `page ${proof.page}`,
    proof.publishedOn ? `published ${date(proof.publishedOn)}` : `collected ${date(proof.collectedOn)}`,
    ...(url ? [] : ["no public link"]),
  ]
  return `
    <div class="proof">
      <p>${url ? `<a href="${url}" target="_blank" rel="noopener noreferrer">${name}<span aria-hidden="true"> ↗</span><span class="visually-hidden"> (new tab)</span></a>` : name}
        ${originBadge(originOf(proof), evidenceOrigin(proof))}</p>
      <p class="proof-details">${details.join(" · ")}</p>
      <p class="proof-text">${escape(proof.justification)}</p>
    </div>`
}

const rowHtml = (row: SheetRow) => `
  <tr>
    <th scope="row">${escape(row.name)}${row.indicator?.period ? `<small>${escape(row.indicator.period)}</small>` : ""}</th>
    <td>${valueHtml(row)}</td>
    <td>${row.evidence.map(evidenceHtml).join("") || "No evidence"}</td>
  </tr>`

const rowsTable = (title: string, head: string, rows: string) => `
  <div class="table-scroll" tabindex="0" role="region" aria-label="${escape(title)}">
    <table class="proof-table">
      <caption>${escape(title)}</caption>
      <thead><tr><th scope="col">${head}</th><th scope="col">Answer</th><th scope="col">Evidence</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`

function pillarDetails(sheet: PillarSheet) {
  const used = sheet.figures.filter((row) => row.used)
  const informative = sheet.figures.filter((row) => !row.used)
  const sourced = sheet.otherEvidence.map((proof) =>
    `<tr><th scope="row">Values used for the stars</th><td>See the evidence</td><td>${evidenceHtml(proof)}</td></tr>`).join("")
  return `
    <details class="panel pillar-details">
      <summary><span class="pillar-name">${escape(sheet.name)}</span> ${starsHtml(sheet.score.effectiveStars)}
        ${sheet.simulated ? originBadge("simulated") : ""}</summary>
      <p class="pillar-reason">${escape(sheet.justification)}</p>
      ${sheet.questions.length ? rowsTable("Checklist questions", "Question", sheet.questions.map(rowHtml).join("")) : ""}
      ${used.length || sourced ? rowsTable("Indicators used for the stars", "Indicator", sourced + used.map(rowHtml).join("")) : ""}
      ${informative.length ? rowsTable("For information, not used for the stars", "Indicator", informative.map(rowHtml).join("")) : ""}
    </details>`
}

const pillarRow = (sheet: PillarSheet) => `
  <tr>
    <th scope="row">${escape(sheet.name)} ${sheet.simulated ? originBadge("simulated") : ""}
      ${sheet.questions.length ? `<small>based on ${sheet.answers} of ${sheet.questions.length} answers</small>` : ""}</th>
    <td>${starsHtml(sheet.score.effectiveStars)}</td>
    <td class="number">${quantity(sheet.score.weightPct, "%")}</td>
    <td class="number">${quantity(sheet.score.contributionPoints)}</td>
  </tr>`

function scorePanel(score: CompanyScore | null, sheets: PillarSheet[], simulated: boolean) {
  const origin = simulated ? `<p>${originBadge("simulated")} This score rests on simulated evidence.</p>` : ""
  const coverage = `<p>Coverage: <strong>${coverageText(score?.coveragePct ?? null)}</strong> of the expected evidence</p>`
  if (score && score.globalScore !== null) {
    return `
      <section class="panel score-panel" aria-labelledby="score-title">
        <h2 id="score-title">Global score</h2>
        <p class="score-value"><strong data-count>${quantity(score.globalScore)}</strong><span>/100</span></p>
        <p class="score-profile">${profile(score.globalScore)}</p>
        ${coverage}${origin}
      </section>`
  }
  const missing = missingProofs(sheets)
  return `
    <section class="panel score-panel" aria-labelledby="score-title">
      <h2 id="score-title">Global score</h2>
      <p class="score-missing">${!score ? "Not evaluated" : score.status === "pending" ? "Pending" : "Missing evidence"}</p>
      ${missing.length ? `<ul class="missing-list">${missing.map((gap) => `
        <li><strong>${escape(gap.pillar)}</strong>: ${escape(gap.reason)}
          ${gap.items.length ? `<ul>${gap.items.map((item) => `<li>${escape(item)}</li>`).join("")}</ul>` : ""}</li>`).join("")}</ul>` : ""}
      ${score ? coverage : ""}${origin}
    </section>`
}

function aiPanel(ai: AiProfile | null) {
  const item = (name: string, value: string, origin: DataOrigin | null, detail: string) => `
    <div><dt>${name}</dt><dd>${value} ${origin ? originBadge(origin) : ""}</dd><dd class="ai-detail">${escape(detail)}</dd></div>`
  const missing = aiMissingReason(ai)
  return `
    <section class="panel ai-panel" aria-labelledby="ai-title">
      <h2 id="ai-title">AI score and expected return</h2>
      ${ai ? `<dl>
        ${item("AI score", aiScoreText(ai), ai.aiScoreOrigin, ai.aiScore === null ? missing : `${aiScoreSource(ai)}. ${ai.aiScoreJustification}`)}
        ${item("AI factor", aiFactorText(ai), ai.aiFactorOrigin, ai.aiFactor === null ? missing : "Sensitivity to a Big Tech basket")}
        ${item("Expected return per year", expectedReturnText(ai), ai.expectedReturnOrigin, ai.expectedReturnPct === null ? missing : returnRangeText(ai))}
      </dl>` : "<p>No AI profile for this company.</p>"}
      <p class="muted">Separate figures: they change neither the stars nor the global score.</p>
    </section>`
}

export async function renderCompany(content: HTMLElement, issuerId: string) {
  const lens = await loadDigitalLens()
  const company = lens.getCompany(issuerId)
  if (!company) {
    content.innerHTML = `
      <div>
        ${heading("Company not found")}
        <p class="muted">No company has the identifier “${escape(issuerId)}”${lens.demo ? " in Demo mode. Try the Portfolio mode at the top of the page" : ""}.</p>
        <p><a class="button" href="#companies">Back to companies</a></p>
      </div>`
    return
  }
  // The sheet stays readable when the AI profiles cannot be loaded.
  const ai = lens.simulated ? null : await loadAi().then((data) => data.getAiProfile(issuerId)).catch(() => null)
  const score = lens.getCurrentScore(issuerId)
  const sheets = score ? pillarSheets(score, lens.getIndicators(issuerId), lens.getEvidence(issuerId)) : []
  const simulated = lens.simulated || lens.hasSimulatedData(issuerId)
  const pockets = lens.getPositions().flatMap((p) => p.issuerId === issuerId && p.inPortfolio && p.pocket ? [capitalize(p.pocket)] : [])
  const exposure = score?.pillars.thematicExposure.effectiveStars ?? null

  content.innerHTML = `
    <div>
      <a class="back" href="#companies">← Companies</a>
      <div class="heading"><div>
        <h1>${escape(company.name)} ${simulated
          ? originBadge("simulated", "At least one evidence record of this company is simulated")
          : originBadge("real", "No simulated evidence: published documents and the fund data set")}</h1>
        <p>${[
          company.ticker ? `Ticker ${escape(company.ticker)}` : `Ticker not provided${company.isin ? ` (ISIN ${escape(company.isin)})` : ""}`,
          pockets.length ? `${[...new Set(pockets)].join(" and ")} pocket` : "No pocket",
        ].join(" · ")}</p>
      </div></div>
      ${simulationBanner(lens.simulated)}
      <div class="sheet-top">
        ${scorePanel(score, sheets, simulated)}
        ${score ? `
        <section class="panel" aria-labelledby="pillars-title">
          <h2 id="pillars-title">The five pillars</h2>
          <div class="table-scroll" tabindex="0" role="region" aria-labelledby="pillars-title">
            <table class="pillar-table">
              <thead><tr><th scope="col">Pillar</th><th scope="col">Stars</th><th class="number" scope="col">Weight</th><th class="number" scope="col">Points</th></tr></thead>
              <tbody>${sheets.map(pillarRow).join("")}</tbody>
            </table>
          </div>
          <p class="muted">Points = weight × stars ÷ 5.</p>
        </section>` : ""}
      </div>
      ${exposure !== null && exposure <= LOW_EXPOSURE_MAX_STARS
        ? `<p class="exposure-alert" role="note"><strong>Low thematic exposure</strong> ${exposure} out of 5 stars for thematic exposure.</p>` : ""}
      ${sheets.length ? `<section class="details-list" aria-labelledby="details-title">
        <h2 id="details-title">Evidence and details by pillar</h2>
        ${sheets.map(pillarDetails).join("")}
      </section>` : ""}
      ${aiPanel(ai)}
    </div>`
  return company.name
}
