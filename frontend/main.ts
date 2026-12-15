import { renderRoute } from "./router.ts"
import { setMode, type Mode } from "./shared/api.ts"

const content = document.querySelector<HTMLElement>("#content")!

document.querySelector(".skip")?.addEventListener("click", (event) => {
  event.preventDefault()
  content.focus()
})

addEventListener("hashchange", () => {
  void renderRoute(content)
  content.focus({ preventScroll: true })
  scrollTo(0, 0)
})

// "Portfolio | Demo" switch of the top bar: the current page reloads with the chosen data set.
document.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach((button) => {
  button.addEventListener("click", () => {
    if (button.getAttribute("aria-pressed") === "true") return
    setMode(button.dataset.mode as Mode)
    void renderRoute(content)
  })
})

void renderRoute(content)
