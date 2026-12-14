import { renderRoute } from "./router.ts"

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
void renderRoute(content)
