import type { WorkshopSnapshot } from "./types.ts"
import { menuEntry, pageTitle, parseRoute, type Route } from "./routes.ts"
import { getMode } from "./shared/api.ts"
import { countUp, orientBars } from "./shared/motion.ts"
import { renderError } from "./shared/ui.ts"
import { renderDashboard } from "./dashboard/dashboard.ts"
import { renderInvestment } from "./dashboard/investment.ts"
import { renderCompanies } from "./research/companies.ts"
import { renderResearch } from "./research/research.ts"
import { renderCompany } from "./analysis/company.ts"
import { renderCompare } from "./analysis/compare.ts"
import { renderIssuer } from "./analysis/issuer.ts"
import { renderMethodology } from "./methodology/methodology.ts"
import { renderBacktest } from "./backtest/backtest.ts"
import { renderAgents } from "./agents/agents.ts"

// Kit data, loaded once and only by the kit pages. A failure allows a new attempt.
let workshop: Promise<WorkshopSnapshot> | undefined
function loadWorkshop() {
  workshop ??= fetch(new URL("api/workshop.json", document.baseURI))
    .then(async (response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return await response.json() as WorkshopSnapshot
    })
    .catch((error) => {
      workshop = undefined
      throw error
    })
  return workshop
}

// Each page draws into its own element and may return a more precise tab title.
async function draw(view: HTMLElement, route: Route): Promise<string | void> {
  switch (route.page) {
    case "dashboard": return renderDashboard(view)
    case "companies": return renderCompanies(view)
    case "company": return renderCompany(view, route.id)
    case "compare": return renderCompare(view, route.ids)
    case "methodology": return renderMethodology(view)
    case "backtest": return renderBacktest(view)
    case "agents": return renderAgents(view)
    case "investment": return renderInvestment(view, await loadWorkshop())
    case "research": return renderResearch(view, await loadWorkshop())
    case "issuer": {
      const issuer = (await loadWorkshop()).issuers.find((item) => item.id === route.id)
      if (issuer) {
        renderIssuer(view, issuer)
        return issuer.name
      }
      view.innerHTML = '<div class="heading"><h1>Issuer not found</h1></div><a class="button" href="#research">Back to research</a>'
      return
    }
    case "notFound":
      view.innerHTML = '<div class="heading"><h1>Page not found</h1></div><a class="button" href="#dashboard">Back to the dashboard</a>'
  }
}

let current = 0

// Pages that show the DigitalLens portfolio. In Portfolio mode they carry the model portfolio notice.
const portfolioPages = new Set<Route["page"]>(["dashboard", "companies", "company", "compare"])

function showMode(route: Route) {
  const mode = getMode()
  document.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach((button) =>
    button.setAttribute("aria-pressed", String(button.dataset.mode === mode)))
  const notice = document.querySelector<HTMLElement>("#portfolio-notice")
  if (notice) notice.hidden = !(mode === "portfolio" && portfolioPages.has(route.page))
}

// Browser tab and top bar of the application frame (frontend/index.html).
function showTitle(title: string) {
  document.title = `DigitalLens · IAM · ${title}`
  const bar = document.querySelector("#page-title")
  if (bar) bar.textContent = title
}

export async function renderRoute(content: HTMLElement) {
  const route = parseRoute(location.hash)
  const visit = ++current
  const entry = menuEntry(route)
  showTitle(pageTitle(route))
  showMode(route)
  document.querySelectorAll<HTMLElement>("nav [data-view]").forEach((item) => {
    if (item.dataset.view === entry) item.setAttribute("aria-current", "page")
    else item.removeAttribute("aria-current")
  })
  content.setAttribute("aria-busy", "true")
  // The loading message only appears for slow loads, so fast pages switch without flashing.
  const slow = setTimeout(() => {
    if (visit === current) content.innerHTML = '<p role="status" class="page-enter">Loading data…</p>'
  }, 250)

  const view = document.createElement("div")
  view.className = "page-enter"
  try {
    const title = await draw(view, route)
    if (visit !== current) return // a newer navigation has started
    if (title) showTitle(title)
    content.dataset.page = route.page
    content.replaceChildren(view)
    orientBars(view)
    countUp(view)
  } catch (error) {
    if (visit !== current) return
    content.dataset.page = route.page
    renderError(content, error, () => void renderRoute(content))
  } finally {
    clearTimeout(slow)
    if (visit === current) content.setAttribute("aria-busy", "false")
  }
}
