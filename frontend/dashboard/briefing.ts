// "AI agents briefing": the window that opens when the user arrives on the Dashboard (page load or coming
// from another page), in Portfolio and Demo modes. Switching modes does not reopen it.
// It only reads what the agents already saved (Macro, AI, News) and the Dashboard figures from metrics.ts:
// nothing is recalculated here. No CSS import, so Node can test the pure functions (test/briefing.mjs).
import { date, escape, quantity } from "../format.ts"
import { ratePct } from "../shared/ai.ts"
import type { MacroRate, MacroSnapshot, NewsItem, NewsSnapshot } from "../shared/types.ts"
import type { QuadrantTable } from "./metrics.ts"

export type BriefingNews = { total: number, rss: number, universe: number, rssCompanies: number }

export type BriefingData = {
  day: string // local day of the visit, YYYY-MM-DD
  riskFree: MacroRate | null
  opportunities: number | null
  bubbleRisks: number | null
  news: BriefingNews | null
  latest: NewsItem[]
}

// Day of the user's calendar (not UTC), shown under the title.
export function localDay(now: Date) {
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export function briefingData(
  macro: MacroSnapshot | null,
  table: QuadrantTable | null,
  news: NewsSnapshot | null,
  latest: NewsItem[],
  now: Date,
): BriefingData {
  const count = (quadrant: "opportunity" | "bubbleRisk") =>
    table ? table.cells.find((cell) => cell.quadrant === quadrant)?.companies ?? 0 : null
  const rss = news ? news.items.filter((item) => item.feed === "rss") : []
  return {
    day: localDay(now),
    riskFree: macro?.rates.find((rate) => rate.seriesKey === macro.riskFreeSeries) ?? null,
    opportunities: count("opportunity"),
    bubbleRisks: count("bubbleRisk"),
    news: news ? {
      total: news.items.length,
      rss: rss.length,
      universe: news.items.length - rss.length,
      rssCompanies: new Set(rss.map((item) => item.issuerId)).size,
    } : null,
    latest,
  }
}

const card = (agent: string, source: string, value: string, detail: string) => `
  <li class="briefing-card">
    <span class="briefing-agent">${escape(agent)} <span class="agent-mention">${escape(source)}</span></span>
    <strong class="briefing-value">${value}</strong>
    <span class="briefing-detail">${detail}</span>
  </li>`

const plural = (n: number, one: string, many: string) => `${quantity(n)} ${n === 1 ? one : many}`

function newsLine(item: NewsItem, company: string | undefined) {
  return `
    <li class="briefing-news-item">
      <a href="${escape(item.url)}" target="_blank" rel="noopener noreferrer">${escape(item.title)}</a>
      <span class="briefing-news-meta">${company ? `${escape(company)} · ` : ""}<time datetime="${escape(item.publishedAt)}">${escape(date(item.publishedAt))}</time></span>
    </li>`
}

// Content of the window. The title is "today" with the visit date; each card names the agent and its source.
// Companies are always named (names(id)), never shown by their ticker, ISIN or identifier.
export function briefingHtml(data: BriefingData, names: (id: string) => string | undefined = () => undefined) {
  const macro = data.riskFree
    ? card("Macro agent", "ECB", ratePct(data.riskFree.valuePct), `€STR (risk-free rate) · observed ${escape(date(data.riskFree.observedOn))}`)
    : card("Macro agent", "ECB", "—", "ECB rate unavailable")
  const ai = data.opportunities !== null && data.bubbleRisks !== null
    ? card("AI agent", "AI factor simulated", `<span class="briefing-line">${quantity(data.opportunities)} <small>Opportunities</small></span><span class="briefing-line">${quantity(data.bubbleRisks)} <small>Bubble risks</small></span>`,
      "Companies in the “AI score vs AI factor” table")
    : card("AI agent", "AI factor simulated", "—", "AI profiles unavailable")
  const news = data.news
    ? card("News agent", "RSS + universe.csv", plural(data.news.total, "headline", "headlines"),
      `${plural(data.news.rss, "RSS headline", "RSS headlines")} on ${plural(data.news.rssCompanies, "company", "companies")} · ${quantity(data.news.universe)} from universe.csv`)
    : card("News agent", "RSS + universe.csv", "—", "No news saved")
  const latest = data.latest.length
    ? `<ul class="briefing-news">${data.latest.map((item) => newsLine(item, names(item.issuerId))).join("")}</ul>`
    : '<p class="muted">No news saved yet.</p>'
  return `
    <div class="briefing-body">
      <button type="button" class="briefing-close" data-briefing-close aria-label="Close the briefing">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      </button>
      <p class="briefing-eyebrow">AI agents briefing</p>
      <h2 id="briefing-title">Here is what your agents found today</h2>
      <p class="briefing-date"><time datetime="${escape(data.day)}">${escape(date(data.day))}</time></p>
      <ul class="briefing-cards">${macro}${ai}${news}</ul>
      <h3 class="briefing-subtitle">Latest news</h3>
      ${latest}
      <div class="briefing-actions">
        <a class="button briefing-secondary" href="#agents" data-briefing-agents>See all agents</a>
        <button type="button" class="primary" data-briefing-close>Open dashboard</button>
      </div>
    </div>`
}

// The window opens on a page load (no page shown yet) and when the user arrives from another page.
// The "Portfolio | Demo" switch redraws the Dashboard over itself: the previous page is then "dashboard".
export const opensOnArrival = (previousPage: string | undefined) => previousPage !== "dashboard"

// Tab from the last focusable element goes back to the first, Shift+Tab from the first goes to the last.
export function nextFocus(index: number, count: number, backwards: boolean) {
  if (count <= 0) return -1
  if (index < 0) return backwards ? count - 1 : 0
  return (index + (backwards ? count - 1 : 1)) % count
}

const focusable = "a[href], button:not([disabled]), [tabindex]:not([tabindex='-1'])"

// Wires the <dialog>: close by the cross, the "Open dashboard" button, Escape or a click beside the window;
// the focus stays inside while it is open and comes back to the "AI briefing" button when it closes.
export function connectBriefing(dialog: HTMLDialogElement, opener: HTMLButtonElement) {
  // true when the window is on screen (false if the page was left before it could open).
  const open = () => {
    if (!dialog.isConnected) return false
    if (!dialog.open) dialog.showModal()
    dialog.querySelector<HTMLElement>(".primary")?.focus()
    return true
  }
  dialog.addEventListener("close", () => {
    if (opener.isConnected) opener.focus()
  })
  dialog.querySelectorAll("[data-briefing-close]").forEach((button) => button.addEventListener("click", () => dialog.close()))
  // The link changes the page: close first, the router then draws the Agents page.
  dialog.querySelector("[data-briefing-agents]")?.addEventListener("click", () => dialog.close())
  // The body fills the dialog, so a click whose target is the dialog itself landed on the backdrop.
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close()
  })
  dialog.addEventListener("keydown", (event) => {
    if (event.key !== "Tab") return
    const items = [...dialog.querySelectorAll<HTMLElement>(focusable)]
    const next = nextFocus(items.indexOf(document.activeElement as HTMLElement), items.length, event.shiftKey)
    if (next < 0) return
    event.preventDefault()
    items[next]!.focus()
  })
  opener.addEventListener("click", open)
  return open
}
