import type { WorkshopSnapshot } from "./types.ts"
import { renderIssuer } from "./analysis/issuer.ts"
import { renderInvestment } from "./dashboard/investment.ts"
import { renderResearch } from "./research/research.ts"

export function renderRoute(content: HTMLElement, snapshot: WorkshopSnapshot) {
  const route = location.hash.slice(1)
  const research = route === "research" || route.startsWith("research/")
  const view = research ? "research" : "investment"
  const issuer = research && snapshot.issuers.find((item) => route === `research/${encodeURIComponent(item.id)}`)
  const title = research ? "Research" : "Investment"
  document.title = `Workshop · ${issuer ? issuer.name : title}`
  document.querySelectorAll<HTMLElement>("nav [data-view]").forEach((item) => {
    if (item.dataset.view === view) item.setAttribute("aria-current", "page")
    else item.removeAttribute("aria-current")
  })

  if (issuer) renderIssuer(content, issuer)
  else if (route.startsWith("research/")) {
    content.innerHTML = '<div class="heading"><h1>Issuer not found</h1></div><a class="button" href="#research">Back to research</a>'
  } else if (research) renderResearch(content, snapshot)
  else renderInvestment(content, snapshot)
}
