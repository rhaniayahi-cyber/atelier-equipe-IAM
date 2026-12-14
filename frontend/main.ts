import type { WorkshopSnapshot } from "./types.ts"
import { renderRoute } from "./router.ts"

const content = document.querySelector<HTMLElement>("#content")!
let snapshot: WorkshopSnapshot | undefined

document.querySelector(".skip")?.addEventListener("click", (event) => {
  event.preventDefault()
  content.focus()
})

async function load() {
  content.setAttribute("aria-busy", "true")
  content.innerHTML = '<p role="status">Loading data…</p>'
  try {
    const response = await fetch(new URL("api/workshop.json", document.baseURI))
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    snapshot = await response.json() as WorkshopSnapshot
    renderRoute(content, snapshot)
  } catch {
    snapshot = undefined
    content.innerHTML = '<h1>Data unavailable</h1><p role="alert">Could not load the dashboard.</p><button id="retry" type="button">Retry</button>'
    content.querySelector("#retry")?.addEventListener("click", () => void load())
  } finally {
    content.setAttribute("aria-busy", "false")
  }
}

addEventListener("hashchange", () => {
  if (snapshot) renderRoute(content, snapshot)
  content.focus({ preventScroll: true })
  scrollTo(0, 0)
})
void load()
