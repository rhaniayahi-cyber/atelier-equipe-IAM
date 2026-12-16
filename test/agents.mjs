// Node 24 checks the "AI Agents" profiles, the news helpers and the agent mentions of the Dashboard.
import assert from "node:assert/strict"
import { AGENT_PROFILES, agentStatus } from "../frontend/agents/profiles.ts"
import { aiScoreSource, macroBanner } from "../frontend/shared/ai.ts"
import { getLatestNews, getNews, loadAgents, loadNews } from "../frontend/shared/api.ts"
import { newsItemHtml, newsListHtml } from "../frontend/shared/news.ts"
import { validateJournal, validateNews } from "../frontend/shared/validate.ts"

const base = process.argv[2]
globalThis.document = { baseURI: base + "index.html#agents" }

// Three agents, each with a mission, tools, sources and what it feeds.
assert.deepEqual(AGENT_PROFILES.map(p => p.id), ["macro", "ai", "news"])
for (const p of AGENT_PROFILES) assert.ok(p.mission && p.tools.length && p.sources.length && p.feeds.length && p.command, p.id)
assert.ok(AGENT_PROFILES[0].feeds.some(f => f.startsWith("Expected return")))
assert.ok(AGENT_PROFILES[1].feeds.includes("AI score") && AGENT_PROFILES[1].feeds.some(f => f.includes("pillars")))
assert.ok(AGENT_PROFILES[2].tools.some(t => t.includes("RSS")))

const report = { agentId: "macro", name: "Macro agent", mode: "live", ranAt: "2026-12-16T10:00:00Z", status: "ok",
  sources: ["ECB"], results: 2, resultLabel: "2 rates", feeds: ["Expected return"], message: "" }
assert.deepEqual(agentStatus(report), { label: "Live", tone: "live" })
assert.deepEqual(agentStatus({ ...report, mode: "simulation" }), { label: "Simulation mode", tone: "simulation" })
assert.deepEqual(agentStatus({ ...report, status: "failed", results: 0 }), { label: "Last run failed", tone: "failed" })
assert.deepEqual(agentStatus(undefined), { label: "Never run", tone: "never" })
assert.throws(() => validateJournal({ reports: [{ ...report, status: "failed" }] }), /rapport d'agent/)
const journal = await loadAgents()
assert.ok(journal.reports.every(r => ["macro", "ai", "news"].includes(r.agentId)))

// News: getNews(id) for the company sheet, newest first; the Dashboard takes the 3 latest of the real companies.
const saved = await loadNews()
const mine = await getNews("SU.PA")
assert.ok(mine.every((item, i) => item.issuerId === "SU.PA" && (i === 0 || mine[i - 1].publishedAt >= item.publishedAt)))
assert.deepEqual(await getNews("UNKNOWN"), [])
const latest = await getLatestNews(["SU.PA", "PRY.MI", "PWR"], 3)
assert.ok(latest.length <= 3 && latest.every(i => ["SU.PA", "PRY.MI", "PWR"].includes(i.issuerId)))
if (saved.items.length) assert.equal(latest.length, 3)

// Helpers escape the text and open the publisher's page in a new tab; nothing beyond title, source, date.
const item = { issuerId: "SU.PA", title: "Grid <b>deal</b> & more", publishedAt: "2026-12-15T09:00:00Z",
  source: "Reuters", url: "https://example.org/a?x=1&y=2", feed: "rss" }
const html = newsItemHtml(item, "Schneider Electric")
assert.ok(html.includes("Grid &lt;b&gt;deal&lt;/b&gt; &amp; more") && html.includes('href="https://example.org/a?x=1&amp;y=2"'))
assert.ok(html.includes('target="_blank" rel="noopener noreferrer"') && html.includes("Reuters") && html.includes("15 Dec 2026"))
assert.ok(html.includes("via Google News RSS"))
assert.ok(newsListHtml([]).includes("No news saved yet"))
assert.throws(() => validateNews({ retrievedAt: "2026-12-16T12:00:00Z", sources: [], simulated: false,
  items: [{ ...item, description: "article text" }] }), /actualité/)

// Agent mentions on the Dashboard: the ECB banner and the AI score tooltip.
const macro = { source: "ECB Data Portal (European Central Bank)", retrievedAt: "2026-12-16T10:00:00Z", riskFreeSeries: "EST",
  simulated: false, rates: [{ seriesKey: "EST", name: "€STR", valuePct: 2.443, observedOn: "2026-12-15", url: "https://x" }] }
assert.ok(macroBanner(macro, new Date("2026-12-16")).includes("by Macro agent · ECB"))
assert.equal(aiScoreSource({ aiScoreOrigin: "simulated" }), "AI agent (simulation)")
assert.equal(aiScoreSource({ aiScoreOrigin: "real" }), "Analyst (annual report)")
assert.equal(aiScoreSource(null), "")

console.log(`agents: ${AGENT_PROFILES.length} profiles, ${journal.reports.length} reports, ${saved.items.length} news`)
