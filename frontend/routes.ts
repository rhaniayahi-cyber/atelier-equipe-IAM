// Addresses of every page. Pure functions only: no DOM and no CSS import, so Node can test this file.

export type Page =
  | "dashboard" | "companies" | "company" | "compare" | "methodology" | "backtest" | "agents"
  | "investment" | "research" | "issuer" | "notFound"

export type Route =
  | { page: "dashboard" | "companies" | "methodology" | "backtest" | "agents" | "investment" | "research" | "notFound" }
  | { page: "company" | "issuer"; id: string }
  | { page: "compare"; ids: string[] }

export const HOME: Route = { page: "dashboard" }

const singlePages = ["dashboard", "companies", "methodology", "backtest", "agents", "investment", "research"] as const
type SinglePage = typeof singlePages[number]

// Reads "#company/DEMO_A" as { page: "company", id: "DEMO_A" }. Unknown addresses give notFound.
export function parseRoute(hash: string): Route {
  const raw = hash.replace(/^#/, "")
  if (raw === "") return HOME
  let parts: string[]
  try {
    parts = raw.split("/").map(decodeURIComponent)
  } catch {
    return { page: "notFound" }
  }
  const [head, ...rest] = parts as [string, ...string[]]
  if (rest.length === 0 && (singlePages as readonly string[]).includes(head)) return { page: head as SinglePage }
  if (head === "company" && rest.length === 1 && rest[0]) return { page: "company", id: rest[0] }
  if (head === "compare" && rest.length <= 2 && rest.every(Boolean)) return { page: "compare", ids: rest }
  // Kit behaviour: anything under research/ is an issuer sheet, possibly "Issuer not found".
  if (head === "research") return { page: "issuer", id: rest.join("/") }
  return { page: "notFound" }
}

export const companyHref = (id: string) => `#company/${encodeURIComponent(id)}`
export const compareHref = (...ids: string[]) => ["#compare", ...ids.map(encodeURIComponent)].join("/")

// Menu entry highlighted for each page (data-view in index.html), null when none applies.
const menu: Record<Page, string | null> = {
  dashboard: "dashboard",
  companies: "companies",
  company: "companies",
  compare: "compare",
  methodology: "methodology",
  backtest: "backtest",
  agents: "agents",
  investment: "investment",
  research: "research",
  issuer: "research",
  notFound: null,
}
export const menuEntry = (route: Route) => menu[route.page]

const titles: Record<Page, string> = {
  dashboard: "Dashboard",
  companies: "Companies",
  company: "Company",
  compare: "Compare",
  methodology: "Methodology",
  backtest: "Backtest",
  agents: "AI Agents",
  investment: "Investment",
  research: "Research",
  issuer: "Research",
  notFound: "Page not found",
}
export const pageTitle = (route: Route) => titles[route.page]
