// Node 24 checks the "AI agents briefing" window of the Dashboard (frontend/dashboard/briefing.ts)
// and the new order of the Dashboard, on the files served by the API.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { briefingData, briefingHtml, connectBriefing, localDay, nextFocus, opensOnArrival } from "../frontend/dashboard/briefing.ts"
import { buildPositionRows, quadrantTable } from "../frontend/dashboard/metrics.ts"
import { getLatestNews, loadAi, loadDigitalLens, loadMacro, loadNews } from "../frontend/shared/api.ts"

const base = process.argv[2]
globalThis.document = { baseURI: base + "index.html#dashboard" }

// 1. Content, built from the saved files only (Portfolio mode).
const lens = await loadDigitalLens("portfolio")
const [macro, ai, news] = await Promise.all([loadMacro(), loadAi(), loadNews()])
const rows = buildPositionRows(lens, ai)
const table = quadrantTable(rows)
const real = lens.getCompanies().filter(c => !lens.hasSimulatedData(c.issuerId)).map(c => c.issuerId)
const latest = await getLatestNews(real, 3)
const now = new Date(2026, 11, 16, 9, 30)
const data = briefingData(macro, table, news, latest, now)

assert.equal(data.day, "2026-12-16")
// Macro card: the €STR saved by the Macro agent, with its date.
assert.equal(data.riskFree.seriesKey, macro.riskFreeSeries)
// AI card: the same counts as the "AI score vs AI factor" table (nothing recalculated).
assert.equal(data.opportunities, table.cells.find(c => c.quadrant === "opportunity").companies)
assert.equal(data.bubbleRisks, table.cells.find(c => c.quadrant === "bubbleRisk").companies)
// News card: every saved headline, split by feed.
assert.equal(data.news.total, news.items.length)
assert.equal(data.news.rss + data.news.universe, news.items.length)
assert.ok(latest.length <= 3)

const names = id => lens.getCompany(id)?.name
const html = briefingHtml(data, names)
assert.match(html, /<h2 id="briefing-title">Here is what your agents found today<\/h2>/)
assert.match(html, /<time datetime="2026-12-16">16 Dec 2026<\/time>/)
for (const text of ["Macro agent", "AI agent", "News agent", "Opportunities", "Bubble risks", "€STR", "Latest news"]) {
  assert.ok(html.includes(text), text)
}
assert.match(html, /<a class="button briefing-secondary" href="#agents" data-briefing-agents>See all agents<\/a>/)
assert.match(html, /<button type="button" class="primary" data-briefing-close>Open dashboard<\/button>/)
assert.match(html, /class="briefing-close" data-briefing-close aria-label="Close the briefing"/)
for (const item of latest) {
  assert.ok(html.includes(`href="${item.url.replaceAll("&", "&amp;")}" target="_blank" rel="noopener noreferrer"`), item.url)
  if (names(item.issuerId)) assert.ok(html.includes(names(item.issuerId).replaceAll("&", "&amp;")), item.issuerId)
}

// Headlines are escaped; missing files give "—", never 0.
const item = { issuerId: "PWR", title: "<b>Quanta</b> & co", publishedAt: "2026-12-15T08:00:00Z",
  source: "Test", url: "https://example.com/a?x=1&y=2", feed: "rss" }
const safe = briefingHtml(briefingData(null, null, null, [item], now), () => "Quanta Services")
assert.ok(safe.includes("&lt;b&gt;Quanta&lt;/b&gt; &amp; co") && !safe.includes("<b>Quanta"))
assert.ok(safe.includes('href="https://example.com/a?x=1&amp;y=2"'))
assert.ok(safe.includes("ECB rate unavailable") && safe.includes("AI profiles unavailable") && safe.includes("No news saved"))
assert.ok(briefingHtml(briefingData(null, null, null, [], now)).includes("No news saved yet."))

// 2. Companies are named, never shown by their code; the visit day is the user's calendar day.
assert.equal(localDay(new Date(2026, 0, 5, 23, 59)), "2026-01-05")
const meta = [...html.matchAll(/<span class="briefing-news-meta">(.*?)<time/g)].map(m => m[1])
assert.equal(meta.length, latest.length)
for (const text of meta) {
  for (const c of lens.getCompanies()) {
    for (const code of [c.issuerId, c.ticker, c.isin].filter(Boolean)) assert.ok(!text.includes(code), `${code} in "${text}"`)
  }
}
const unnamed = briefingHtml(briefingData(null, null, null, [item], now), () => undefined)
assert.ok(!unnamed.match(/briefing-news-meta">[^<]*PWR/), "no name: the code is never shown instead")

// 3. Keyboard: Tab loops inside the window.
assert.equal(nextFocus(0, 3, false), 1)
assert.equal(nextFocus(2, 3, false), 0)
assert.equal(nextFocus(0, 3, true), 2)
assert.equal(nextFocus(-1, 3, false), 0)
assert.equal(nextFocus(-1, 3, true), 2)
assert.equal(nextFocus(0, 0, false), -1)

// 4. Behaviour of the window, with a small fake DOM (no browser in the tests).
class Fake {
  constructor(name) { this.name = name; this.listeners = {}; this.isConnected = true }
  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn) }
  fire(type, event = {}) { for (const fn of this.listeners[type] ?? []) fn({ target: this, preventDefault() { event.prevented = true }, ...event }) }
  focus() { globalThis.document.activeElement = this }
}
const cross = new Fake("cross"), agents = new Fake("agents"), primary = new Fake("primary"), opener = new Fake("opener")
const dialog = new Fake("dialog")
dialog.open = false
dialog.showModal = () => { dialog.open = true }
dialog.close = () => { if (dialog.open) { dialog.open = false; dialog.fire("close") } }
dialog.querySelectorAll = selector => selector === "[data-briefing-close]" ? [cross, primary] : [cross, agents, primary]
dialog.querySelector = selector => selector === ".primary" ? primary : selector === "[data-briefing-agents]" ? agents : null

const open = connectBriefing(dialog, opener)
assert.equal(open(), true)
assert.equal(dialog.open, true)
assert.equal(document.activeElement, primary, "focus moves into the window")
// Tab from the last button goes back to the cross; Shift+Tab from the cross goes to the last button.
const tab = { key: "Tab", shiftKey: false }
dialog.fire("keydown", tab)
assert.equal(document.activeElement, cross)
assert.equal(tab.prevented, true)
dialog.fire("keydown", { key: "Tab", shiftKey: true })
assert.equal(document.activeElement, primary)
// A click inside the window keeps it open; a click on the backdrop (target = the dialog) closes it.
dialog.listeners.click[0]({ target: primary })
assert.equal(dialog.open, true)
dialog.fire("click")
assert.equal(dialog.open, false)
assert.equal(document.activeElement, opener, "focus comes back to the AI briefing button")
// The button reopens it; the cross, "Open dashboard" and "See all agents" close it.
for (const closer of [cross, primary, agents]) {
  opener.fire("click")
  assert.equal(dialog.open, true)
  closer.fire("click")
  assert.equal(dialog.open, false, closer.name)
}
dialog.isConnected = false
assert.equal(open(), false, "never opens once the page is gone")

// 5. Dashboard order and styles (no calculation changed: the template only moves panels).
const source = readFileSync(new URL("../frontend/dashboard/dashboard.ts", import.meta.url), "utf8")
const page = source.slice(source.indexOf("content.innerHTML"))
const order = ["simulationBanner(", "macroBanner(", "keyFigures(", "${demoWeights}", "positionsTable()",
  "quadrantPanel(quadrants", "pocketsPanel(", "alertsPanel(", "newsPanel("].map(t => page.indexOf(t))
assert.ok(order.every(i => i > 0), "every section is in the page")
assert.deepEqual([...order].sort((a, b) => a - b), order,
  "banners, key figures, weights note, positions, AI score vs AI factor, pockets, alerts, latest news")
assert.match(source, /const briefing = !lens\.simulated/, "Portfolio and Demo (real data) only")
// Opens on a page load and on arrival from another page, never when the Portfolio | Demo switch redraws it.
assert.equal(opensOnArrival(undefined), true, "page load: nothing shown yet")
assert.equal(opensOnArrival("companies"), true, "arrival from Companies")
assert.equal(opensOnArrival("agents"), true, "back from the Agents page")
assert.equal(opensOnArrival("dashboard"), false, "Portfolio | Demo switch on the Dashboard")
assert.match(source, /const opens = opensOnArrival\(document\.querySelector<HTMLElement>\("#content"\)\?\.dataset\.page\)/)
assert.ok(source.indexOf("const opens = opensOnArrival") < source.indexOf("await loadDigitalLens()"),
  "the previous page is read before any await, while the router still shows it")
assert.match(source, /if \(opens\) setTimeout\(open, 0\)/)
assert.ok(!/localStorage|markSeen|briefingMemory/.test(source + readFileSync(new URL("../frontend/dashboard/briefing.ts", import.meta.url), "utf8")))
const css = readFileSync(new URL("../frontend/dashboard/dashboard.css", import.meta.url), "utf8")
assert.match(css, /prefers-reduced-motion: reduce\)\s*\{\s*\[data-page="dashboard"\] \.briefing\[open\]/)
assert.match(css, /\.briefing::backdrop/)

console.log(`briefing: €STR ${data.riskFree.valuePct}%, ${data.opportunities} opportunities, ${data.bubbleRisks} bubble risks, ${data.news.total} headlines`)
