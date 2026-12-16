// Node 24 runs frontend/routes.ts directly: it has no DOM and no CSS import.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { companyHref, compareHref, menuEntry, pageTitle, parseRoute } from "../frontend/routes.ts"

const frontend = new URL("../frontend/", import.meta.url)
const read = path => readFileSync(new URL(path, frontend), "utf8")

// 1. Addresses
const cases = {
  "": { page: "dashboard" },
  "#": { page: "dashboard" },
  "#dashboard": { page: "dashboard" },
  "#companies": { page: "companies" },
  "#methodology": { page: "methodology" },
  "#backtest": { page: "backtest" },
  "#agents": { page: "agents" },
  "#investment": { page: "investment" },
  "#research": { page: "research" },
  "#company/DEMO_A": { page: "company", id: "DEMO_A" },
  "#company/SU.PA": { page: "company", id: "SU.PA" },
  "#company/A%2FB%20C": { page: "company", id: "A/B C" },
  "#compare": { page: "compare", ids: [] },
  "#compare/DEMO_A": { page: "compare", ids: ["DEMO_A"] },
  "#compare/DEMO_A/DEMO_B": { page: "compare", ids: ["DEMO_A", "DEMO_B"] },
  "#research/ASML.AS": { page: "issuer", id: "ASML.AS" },
  "#research/": { page: "issuer", id: "" },
  "#company": { page: "notFound" },
  "#company/": { page: "notFound" },
  "#company/A/B": { page: "notFound" },
  "#compare/A/B/C": { page: "notFound" },
  "#compare//B": { page: "notFound" },
  "#Dashboard": { page: "notFound" },
  "#unknown": { page: "notFound" },
  "#company/%E0": { page: "notFound" },
}
for (const [hash, expected] of Object.entries(cases)) assert.deepEqual(parseRoute(hash), expected, hash)

// Links built by the pages lead back to the same route.
for (const id of ["DEMO_A", "SU.PA", "A/B C", "Ünïcode"]) {
  assert.deepEqual(parseRoute(companyHref(id)), { page: "company", id })
  assert.deepEqual(parseRoute(compareHref(id, "DEMO_B")), { page: "compare", ids: [id, "DEMO_B"] })
}
assert.equal(menuEntry(parseRoute("#company/DEMO_A")), "companies")
assert.equal(menuEntry(parseRoute("#research/ASML.AS")), "research")
assert.equal(menuEntry(parseRoute("#unknown")), null)
assert.equal(pageTitle(parseRoute("")), "Dashboard")
assert.equal(pageTitle(parseRoute("#backtest")), "Backtest")
assert.equal(menuEntry(parseRoute("#backtest")), "backtest")
assert.equal(pageTitle(parseRoute("#agents")), "AI Agents")
assert.equal(menuEntry(parseRoute("#agents")), "agents")

// 2. Every menu link opens an existing page and highlights itself.
const html = read("index.html")
const nav = html.slice(html.indexOf("<nav"), html.indexOf("</nav>"))
const links = [...nav.matchAll(/href="(#[^"]*)" data-view="([^"]+)"/g)].map(match => [match[1], match[2]])
assert.deepEqual(links.map(([href]) => href),
  ["#dashboard", "#companies", "#compare", "#methodology", "#backtest", "#agents", "#investment", "#research"])
for (const [href, view] of links) {
  const route = parseRoute(href)
  assert.notEqual(route.page, "notFound", href)
  assert.equal(menuEntry(route), view, href)
}
assert.match(html, /<html lang="en-GB">/)

// 3. One module and one stylesheet per domain. Domain CSS only targets its own pages.
const domains = {
  "dashboard/dashboard": ["dashboard"],
  "research/companies": null,
  "research/research": ["companies"],
  "analysis/company": null,
  "analysis/compare": null,
  "analysis/analysis": ["company", "compare"],
  "methodology/methodology": ["methodology"],
  "backtest/backtest": ["backtest"],
  "agents/agents": ["agents"],
}
const router = read("router.ts")
for (const [path, pages] of Object.entries(domains)) {
  if (!pages) {
    assert.match(router, new RegExp(`from "\\./${path}\\.ts"`), `${path}.ts is not used by the router`)
    continue
  }
  const css = read(path + ".css").replace(/\/\*[\s\S]*?\*\//g, "")
  const selectors = [...css.matchAll(/([^{}]+)\{/g)].map(match => match[1].trim()).filter(text => !text.startsWith("@"))
  assert.ok(selectors.length > 0, path)
  for (const selector of selectors.flatMap(text => text.split(","))) {
    const scope = selector.trim().match(/^\[data-page="([^"]+)"\]/)
    assert.ok(scope && pages.includes(scope[1]), `${path}.css: "${selector.trim()}" must start with [data-page="${pages.join('" or "')}"]`)
  }
}
for (const [module, css] of [["dashboard/dashboard", "dashboard"], ["research/companies", "research"],
  ["analysis/company", "analysis"], ["analysis/compare", "analysis"], ["methodology/methodology", "methodology"],
  ["backtest/backtest", "backtest"], ["agents/agents", "agents"]]) {
  assert.match(read(module + ".ts"), new RegExp(`import "\\./${css}\\.css"`), module)
}

console.log(`routes: ${Object.keys(cases).length} addresses, ${links.length} menu links, ${Object.keys(domains).length} domain files checked`)
