import "./agents.css"
import { date, escape, quantity } from "../format.ts"
import { loadAgents, loadDigitalLens } from "../shared/api.ts"
import type { AgentReport } from "../shared/types.ts"
import { heading } from "../shared/ui.ts"
import { AGENT_PROFILES, agentStatus, type AgentProfile } from "./profiles.ts"

// "AI Agents" page: one card per agent (mission, tools, sources, status, last run, results, uses),
// then the flow Agents → Scoring engine → Dashboard. Statuses come from api/digitallens-agents.json.

const icons: Record<AgentProfile["id"], string> = {
  macro: '<path d="M4 19h16"/><path d="M6 16V9M10 16V6M14 16v-5M18 16V8"/>',
  ai: '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4v4M9.5 13h.01M14.5 13h.01M9.5 16h5"/><circle cx="12" cy="3.5" r="1"/>',
  news: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M8 9h8M8 12h8M8 15h5"/>',
}

const list = (items: string[]) => `<ul>${items.map((item) => `<li>${escape(item)}</li>`).join("")}</ul>`
const time = (instant: string) =>
  `${escape(date(instant))} · ${escape(instant.slice(11, 16))} UTC`

function card(profile: AgentProfile, report: AgentReport | undefined, analyst: number) {
  const status = agentStatus(report)
  const extra = profile.id === "ai" && analyst
    ? `<p class="agent-note">+ ${quantity(analyst)} companies collected by hand by an analyst (annual reports), never replaced by simulated values.</p>`
    : ""
  return `
    <article class="agent-card" aria-labelledby="agent-${profile.id}">
      <header class="agent-head">
        <span class="agent-icon" aria-hidden="true"><svg viewBox="0 0 24 24">${icons[profile.id]}</svg></span>
        <h2 id="agent-${profile.id}">${escape(profile.name)}</h2>
        <span class="agent-status agent-${status.tone}">${escape(status.label)}</span>
      </header>
      <p class="agent-mission">${escape(profile.mission)}</p>
      ${extra}
      <dl class="agent-facts">
        <div><dt>Tools</dt><dd>${list(profile.tools)}</dd></div>
        <div><dt>Sources</dt><dd>${list(profile.sources)}</dd></div>
        <div><dt>Last run</dt><dd>${report ? `${time(report.ranAt)}${report.status === "failed" ? ` — ${escape(report.message)}` : ""}` : "Never run"}</dd></div>
        <div><dt>Results</dt><dd>${report && report.status === "ok" ? escape(report.resultLabel) : "—"}</dd></div>
        <div><dt>Feeds</dt><dd>${list(profile.feeds)}</dd></div>
      </dl>
      <p class="agent-command"><code>${escape(profile.command)}</code></p>
    </article>`
}

// Agents → Scoring engine → Dashboard, as an ordered list drawn as three boxes with arrows.
const flow = `
  <section class="panel agents-flow-panel" aria-labelledby="flow-title">
    <h2 id="flow-title">How the agents feed the site</h2>
    <ol class="agents-flow">
      <li><strong>Agents</strong><span>Macro · AI · News</span><small>Saved files with source and date</small></li>
      <li><strong>Scoring engine</strong><span>backend/scoring.py · backend/ai_profile.py</span><small>Pillars, AI score, expected return</small></li>
      <li><strong>Dashboard</strong><span>Scores, AI columns, ECB banner, latest news</span><small>Read only, never recalculated</small></li>
    </ol>
  </section>`

export async function renderAgents(content: HTMLElement) {
  const [journal, lens] = await Promise.all([loadAgents(), loadDigitalLens("portfolio")])
  const reports = new Map(journal.reports.map((report) => [report.agentId, report]))
  // Companies of the real portfolio without simulated evidence: collected by the analyst.
  const analyst = lens.getCompanies().filter((c) => !lens.hasSimulatedData(c.issuerId)).length
  content.innerHTML = `
    ${heading("AI Agents", "The agents that collect the data behind DigitalLens, their tools and their last run.")}
    <div class="agents-grid">${AGENT_PROFILES.map((profile) => card(profile, reports.get(profile.id), analyst)).join("")}</div>
    ${flow}
    <p class="agents-source">Source: api/digitallens-agents.json (one report per run, written by each agent) · method in docs/agents.md.</p>`
}
