// Profiles of the DigitalLens agents, shown on the "AI Agents" page (docs/agents.md).
// Pure data and functions only (no DOM, no CSS import), so Node can test this file.
import type { AgentId, AgentReport } from "../shared/types.ts"

export type AgentProfile = {
  id: AgentId
  name: string
  mission: string
  tools: string[]
  sources: string[]
  feeds: string[]
  command: string
}

export const AGENT_PROFILES: AgentProfile[] = [
  {
    id: "macro",
    name: "Macro agent",
    mission: "Fetches the real risk-free rate from the European Central Bank and saves it with its source and date.",
    tools: ["backend/macro.py (Python standard library)", "ECB Data Portal API (CSV, no key)"],
    sources: ["€STR (EST.B.EU000A2X2A25.WT)", "ECB deposit facility rate (FM.D.U2.EUR.4F.KR.DFR.LEV)"],
    feeds: ["Expected return (risk-free rate)", "ECB rate banner on the Dashboard"],
    command: "python3 -m backend.macro --update",
  },
  {
    id: "ai",
    name: "AI agent",
    mission: "Documents the five DigitalLens pillars and the AI score of every holding, each value with its evidence.",
    tools: ["backend/simulate_companies.py (deterministic generator)", "Analyst collection from annual reports"],
    sources: ["data/backtest/positions_2026-11.csv (read only)", "data/research/universe.csv", "Annual reports (data/digitallens/real)"],
    feeds: ["AI score", "DigitalLens pillars (scoring engine)"],
    command: "python3 -m backend.simulate_companies",
  },
  {
    id: "news",
    name: "News agent",
    mission: "Follows the latest headlines on the holdings: titles, dates, sources and links only, never article text.",
    tools: ["backend/news.py (Python standard library)", "Google News RSS (public search feed)"],
    sources: ["Google News RSS: Schneider Electric, Prysmian, Quanta Services", "data/research/universe.csv (latest news)"],
    feeds: ["News monitoring (Dashboard, company sheet)"],
    command: "python3 -m backend.news --update",
  },
]

export type AgentStatus = { label: string, tone: "live" | "simulation" | "failed" | "never" }

// Status shown on the card, read from the agent's last report. An agent that never ran says so.
export function agentStatus(report: AgentReport | undefined): AgentStatus {
  if (!report) return { label: "Never run", tone: "never" }
  if (report.status === "failed") return { label: "Last run failed", tone: "failed" }
  return report.mode === "live" ? { label: "Live", tone: "live" } : { label: "Simulation mode", tone: "simulation" }
}
