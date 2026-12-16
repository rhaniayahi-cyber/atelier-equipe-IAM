import "./dashboard.css"
import { date, escape, quantity } from "../format.ts"
import { companyHref } from "../routes.ts"
import {
  aiFactorText, aiFactorTitle, aiScoreText, aiScoreTitle, expectedReturnText, expectedReturnTitle, macroBanner, quadrantDetails, quadrantLabels,
} from "../shared/ai.ts"
import { coverageText, fundPct, fundPts } from "../shared/display.ts"
import { getLatestNews, loadAi, loadDigitalLens, loadMacro, loadNews } from "../shared/api.ts"
import { newsListHtml } from "../shared/news.ts"
import type { AiModel } from "../shared/types.ts"
import { heading, simulatedDataBadge, simulationBanner } from "../shared/ui.ts"
import { connectTable } from "../view.ts"
import { briefingData, briefingHtml, connectBriefing, opensOnArrival } from "./briefing.ts"
import {
  buildAlerts, buildPositionRows, byWeight, isFullPortfolio, pocketBreakdown, quadrantTable, summarize,
  type Alert, type Breakdown, type PocketShare, type PositionRow, type PositionStatus, type QuadrantCell,
  type QuadrantTable, type Summary,
} from "./metrics.ts"

// Dashboard page: portfolio composition and DigitalLens coverage at a glance (task A2).
// Every figure comes from metrics.ts; this file only builds the HTML.

const statusLabels: Record<PositionStatus, string> = {
  evaluated: "Evaluated",
  suspended: "Suspended",
  pending: "Pending",
  notEvaluated: "Not evaluated",
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

const metric = (name: string, value: string, detail: string) =>
  `<div class="metric"><dt>${escape(name)}</dt><dd>${value}</dd><dd class="metric-detail">${escape(detail)}</dd></div>`

// Real evidence only, then including simulated data. One value when both are the same (Demo: real data only).
function fundCovered(summary: Summary) {
  const real = fundPct(summary.realEvidenceWeightPct)
  const all = fundPct(summary.evaluatedWeightPct)
  if (real === all) return `<span class="metric-pair"><span>${real}<small>Real evidence</small></span></span>`
  return `<span class="metric-pair">
        <span>${real}<small>Real evidence</small></span>
        <span>${all}<small>Including simulated</small></span></span>`
}

function keyFigures(summary: Summary, asOf: string) {
  return `
    <dl class="metrics dashboard-metrics" aria-label="Key figures">
      ${metric("Positions", quantity(summary.positions), `Portfolio date ${asOf}`)}
      ${metric("Portfolio weight shown", fundPct(summary.totalWeightPct),
        isFullPortfolio(summary.totalWeightPct) ? "Whole portfolio, as provided" : "Sample of the total portfolio, not rescaled")}
      ${metric("Companies evaluated", `${quantity(summary.evaluated)} of ${quantity(summary.companies)}`, [
        `${summary.evaluatedReal} real`, `${summary.evaluatedSimulated} simulated`, `${summary.suspended} suspended`,
        ...(summary.pending ? [`${summary.pending} pending`] : []),
        ...(summary.notEvaluated ? [`${summary.notEvaluated} without evaluation`] : []),
      ].join(" · "))}
      ${metric("Fund covered", fundCovered(summary), "Weight of the positions with an evaluated score")}
      ${metric("Average score", quantity(summary.averageScore), "Out of 100 · evaluated companies only")}
    </dl>`
}

// A suspended score is never shown as 0.
function scoreCell(row: PositionRow) {
  if (row.score !== null) return `${quantity(row.score)}<span class="out-of">/100</span>`
  if (row.status === "suspended") return '<span class="status status-suspended">Suspended — missing evidence</span>'
  return `<span class="status">${escape(statusLabels[row.status])}</span>`
}

// AI cell with its tooltip: the source of the value, or the reason why it is missing.
const aiCell = (html: string, title: string) =>
  `<td class="number"${title ? ` title="${escape(title)}"` : ""}>${html}</td>`

function positionRow(row: PositionRow) {
  return `
    <tr>
      <th scope="row"><a class="issuer-link" href="${companyHref(row.id)}">${escape(row.name)}</a>
        ${row.simulatedData ? simulatedDataBadge() : ""}
        <small class="ticker">${escape(row.id)}</small></th>
      <td>${row.pocket ? escape(capitalize(row.pocket)) : "—"}</td>
      <td class="number">${fundPct(row.weightPct)}</td>
      <td class="number">${scoreCell(row)}</td>
      <td>${row.profile ? escape(row.profile) : "—"}</td>
      <td><span class="status status-${row.status}">${escape(statusLabels[row.status])}</span></td>
      <td class="number">${coverageText(row.coveragePct)}</td>
      ${aiCell(aiScoreText(row.ai), aiScoreTitle(row.ai))}
      ${aiCell(aiFactorText(row.ai), aiFactorTitle(row.ai))}
      ${aiCell(expectedReturnText(row.ai), expectedReturnTitle(row.ai))}
    </tr>`
}

// Rows are filled by connectTable (kit pagination, 12 per page), largest weights first.
function positionsTable() {
  return `
    <section class="dashboard-section" aria-labelledby="positions-title">
      <h2 id="positions-title">Positions</h2>
      <div class="table-scroll" tabindex="0" role="region" aria-labelledby="positions-title">
        <table>
          <thead><tr><th scope="col">Company</th><th scope="col">Pocket</th><th class="number" scope="col">Weight</th>
            <th class="number" scope="col">Score</th><th scope="col">Profile</th>
            <th scope="col">Status</th><th class="number" scope="col">Coverage</th>
            <th class="number" scope="col">AI score</th><th class="number" scope="col">AI factor</th>
            <th class="number" scope="col">Expected return</th></tr></thead>
          <tbody></tbody>
        </table>
      </div>
      <div class="pagination"></div>
    </section>`
}

// Bars use the same scale for every pocket: 0 to 100 % of the total portfolio, with a mark at the target.
// In Demo (3 holdings, well under 1% of the fund) the gap to the target means nothing: only weight and target stay.
function pocketItem(share: PocketShare, demo: boolean) {
  const gap = demo ? "" : share.gapPts === 0 ? "on target" : `${fundPts(share.gapPts)} vs target`
  return `
    <li class="pocket">
      <div class="pocket-heading">
        <strong>${escape(capitalize(share.pocket))}</strong>
        <span class="number"><span data-count>${fundPct(share.weightPct)}</span> <span class="muted">/ target ${fundPct(share.targetPct)}</span></span>
      </div>
      <div class="pocket-track" aria-hidden="true">
        <span class="meter"><span class="meter-fill" style="width: ${Math.min(100, Math.max(0, share.weightPct))}%"></span></span>
        <i class="pocket-target" style="left: ${share.targetPct}%"></i>
      </div>
      <p class="pocket-detail">${share.positions} position${share.positions === 1 ? "" : "s"}${gap ? ` · ${escape(gap)}` : ""}</p>
    </li>`
}

function pocketsPanel(breakdown: Breakdown, asOf: string, demo: boolean) {
  const outside = 100 - breakdown.sampleTotalPct
  const note = demo
    ? `<strong>Demo: 3 holdings only.</strong> They weigh ${fundPct(breakdown.sampleTotalPct)} of the fund. Their real weights
        are shown in % of the total portfolio and are <strong>not rescaled to 100%</strong>; the other ${fundPct(outside)} of the fund is hidden in Demo mode.`
    : isFullPortfolio(breakdown.sampleTotalPct)
    ? `<strong>Whole portfolio at ${escape(asOf)}.</strong> The weights add up to ${fundPct(breakdown.sampleTotalPct)} (rounded) and are shown as provided, never rescaled.`
    : `<strong>Sample only.</strong> These positions add up to ${fundPct(breakdown.sampleTotalPct)} of the total portfolio.
        Weights are shown in % of the total portfolio and are <strong>not rescaled to 100%</strong>${outside > 0 ? `; the other ${fundPct(outside)} is not in this data set` : ""}.`
  return `
    <section class="panel dashboard-section" aria-labelledby="pockets-title">
      <h2 id="pockets-title">Allocation by pocket</h2>
      <p class="sample-note">${note}</p>
      <ul class="pockets">${breakdown.pockets.map((share) => pocketItem(share, demo)).join("")}</ul>
      ${breakdown.unassignedPct > 0 ? `<p class="pocket-detail">Positions without a pocket: ${fundPct(breakdown.unassignedPct)}</p>` : ""}
      <p class="pocket-legend"><span class="legend-bar" aria-hidden="true"></span> weight <i class="legend-target" aria-hidden="true"></i> target</p>
    </section>`
}

const alertText: Record<Alert["kind"], { title: string, detail: string }> = {
  lowExposure: { title: "Low thematic exposure", detail: "Thematic exposure at 2 stars or fewer." },
  missingEvidence: { title: "Missing evidence", detail: "Score suspended until the missing evidence is provided." },
}

function alertsPanel(alerts: Alert[]) {
  const items = alerts.map((alert) => `
    <li class="alert alert-${alert.kind}">
      <strong>${escape(alertText[alert.kind].title)}</strong>
      <a class="issuer-link" href="${companyHref(alert.id)}">${escape(alert.name)}</a>
      <span class="muted">${escape(alertText[alert.kind].detail)}</span>
    </li>`).join("")
  return `
    <section class="panel dashboard-section" aria-labelledby="alerts-title">
      <h2 id="alerts-title">Alerts <span class="alert-count">${alerts.length}</span></h2>
      ${alerts.length ? `<div class="alerts-scroll" tabindex="0" role="region" aria-labelledby="alerts-title">
        <ul class="alerts">${items}</ul></div>` : '<p class="muted">No alert.</p>'}
    </section>`
}

// One cell of the "AI score vs AI factor" table: label, companies, weight and the largest names.
function quadrantCellHtml(cell: QuadrantCell) {
  return `
    <td class="quadrant quadrant-${cell.quadrant}">
      <strong>${escape(quadrantLabels[cell.quadrant])}</strong>
      <span class="quadrant-figures">${cell.companies} compan${cell.companies === 1 ? "y" : "ies"} · ${fundPct(cell.weightPct)} of the fund</span>
      <small class="muted">${escape(quadrantDetails[cell.quadrant])}</small>
      ${cell.names.length ? `<small class="quadrant-names">${cell.names.map(escape).join(", ")}${cell.companies > cell.names.length ? "…" : ""}</small>` : ""}
    </td>`
}

function quadrantPanel(table: QuadrantTable, model: AiModel) {
  const cell = (q: QuadrantCell["quadrant"]) => quadrantCellHtml(table.cells.find((c) => c.quadrant === q)!)
  return `
    <section class="panel dashboard-section" aria-labelledby="quadrant-title">
      <h2 id="quadrant-title">AI score vs AI factor</h2>
      <p class="sample-note">AI score: documented AI exposure (adoption, AI vocabulary, R&amp;D). AI factor: sensitivity to a
        Big Tech basket (${escape(model.basket.join(", "))}). <strong>The AI factor is simulated</strong> (no price series in
        the repository). Fixed thresholds: score ${quantity(model.quadrantScore)} and factor ${quantity(model.quadrantFactor)}, lower bound included.</p>
      <div class="table-scroll" tabindex="0" role="region" aria-labelledby="quadrant-title">
        <table class="quadrant-table">
          <thead><tr><td></td><th scope="col">AI factor &lt; ${quantity(model.quadrantFactor)}</th><th scope="col">AI factor ≥ ${quantity(model.quadrantFactor)}</th></tr></thead>
          <tbody>
            <tr><th scope="row">AI score ≥ ${quantity(model.quadrantScore)}</th>${cell("opportunity")}${cell("pricedIn")}</tr>
            <tr><th scope="row">AI score &lt; ${quantity(model.quadrantScore)}</th>${cell("outsideTheme")}${cell("bubbleRisk")}</tr>
          </tbody>
        </table>
      </div>
      ${table.unclassified ? `<p class="pocket-detail">Not classified (AI score or AI factor missing): ${table.unclassified}</p>` : ""}
    </section>`
}

// Two panels side by side; a single panel takes the whole width.
const grid = (...panels: string[]) => {
  const shown = panels.filter(Boolean)
  return shown.length ? `<div class="dashboard-grid${shown.length === 1 ? " dashboard-grid-single" : ""}">${shown.join("")}</div>` : ""
}

// "Latest news" of the real companies, saved by the News agent (titles, sources and dates only).
const newsPanel = (list: string) => `
  <section class="panel dashboard-section" aria-labelledby="news-title">
    <h2 id="news-title">Latest news <span class="agent-mention">by News agent</span></h2>
    <p class="sample-note">The 3 most recent headlines on the companies collected by the analyst. Links open the publisher's page.</p>
    ${list}
  </section>`

export async function renderDashboard(content: HTMLElement) {
  // Page shown before this one, read before the router replaces it: the briefing opens on a page load
  // or when the user comes from another page, never when the "Portfolio | Demo" switch redraws the Dashboard.
  const opens = opensOnArrival(document.querySelector<HTMLElement>("#content")?.dataset.page)
  const lens = await loadDigitalLens()
  // The Macro and AI files never block the page: without them, the banner says so and the columns show "—".
  // Real companies: collected by the analyst, without simulated evidence. Their latest news come from the News agent.
  const real = lens.getCompanies().filter((c) => !lens.hasSimulatedData(c.issuerId)).map((c) => c.issuerId)
  const [macro, ai, news, snapshot] = await Promise.all([
    loadMacro().catch(() => null),
    lens.simulated ? Promise.resolve(null) : loadAi().catch(() => null),
    lens.simulated ? Promise.resolve(null) : getLatestNews(real, 3).catch(() => null),
    lens.simulated ? Promise.resolve(null) : loadNews().catch(() => null),
  ])
  const rows = buildPositionRows(lens, ai ?? undefined)
  const summary = summarize(rows)
  const asOf = rows[0] ? date(rows[0].portfolioDate) : "—"
  const quadrants = ai ? quadrantTable(rows) : null
  const names = (id: string) => lens.getCompany(id)?.name
  // The briefing reads the agents' files: real portfolio (Portfolio) or the 3 real holdings (Demo).
  const briefing = !lens.simulated
  // News of the companies on screen only (Demo: the 3 holdings).
  const shown = new Set(lens.getCompanies().map((c) => c.issuerId))
  const shownNews = snapshot ? { ...snapshot, items: snapshot.items.filter((item) => shown.has(item.issuerId)) } : null
  const demoWeights = lens.demo
    ? `<p class="sample-note demo-weights"><strong>Real weights, not rescaled.</strong> These ${quantity(summary.positions)} positions weigh
        ${fundPct(summary.totalWeightPct)} of the fund; each weight is its real share of the total portfolio, never renormalised to 100%.</p>`
    : ""
  // Order: banners, key figures and the weights note, positions, "AI score vs AI factor", pockets, alerts, news.
  content.innerHTML = `
    <div class="dashboard-top">
      ${heading("Dashboard", "Portfolio view of the electrification fund through the DigitalLens pillars.")}
      ${briefing ? `<button type="button" class="briefing-open" aria-haspopup="dialog">
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><rect x="5" y="8" width="14" height="11" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 4v4M9 13h.01M15 13h.01" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
        AI briefing</button>` : ""}
    </div>
    ${simulationBanner(lens.simulated)}
    ${macroBanner(macro)}
    ${keyFigures(summary, asOf)}
    ${demoWeights}
    ${positionsTable()}
    ${grid(ai && quadrants ? quadrantPanel(quadrants, ai.model) : "", pocketsPanel(pocketBreakdown(rows), asOf, lens.demo))}
    ${grid(alertsPanel(buildAlerts(byWeight(rows))), news ? newsPanel(newsListHtml(news, names)) : "")}
    <p class="dashboard-source">Source: ${lens.simulated ? "api/digitallens.json (fictional demo)"
      : `api/digitallens-portfolio.json (positions of the backtest at 30 Nov 2026, read only)${lens.demo
        ? ", filtered on Schneider Electric, Prysmian and Quanta Services" : ""}`} · weights and coverage in % ·
      scores out of 100 from the DigitalLens scoring engine, read as provided (not recalculated on this page)${lens.simulated ? ""
      : " · scores of companies marked “Simulated data” rest on simulated evidence and only illustrate the method"}${ai
      ? " · expected return = €STR + AI factor × AI risk premium (5%; 3% and 7% in the tooltip), see docs/ai-and-return.md · “sim” marks a simulated value" : ""}.</p>`
  const table = content.querySelector<HTMLElement>("[aria-labelledby='positions-title']")!
  const sorted = byWeight(rows)
  connectTable(table, () => sorted, positionRow, 8)
  if (briefing) {
    const dialog = document.createElement("dialog")
    dialog.className = "briefing"
    dialog.setAttribute("aria-labelledby", "briefing-title")
    dialog.innerHTML = briefingHtml(briefingData(macro, quadrants, shownNews, news ?? [], new Date()), names)
    content.append(dialog)
    const open = connectBriefing(dialog, content.querySelector<HTMLButtonElement>(".briefing-open")!)
    // The router inserts the page after this function returns: open on the next turn, once it is on screen
    // (never if the user has already left the page).
    if (opens) setTimeout(open, 0)
  }
}
