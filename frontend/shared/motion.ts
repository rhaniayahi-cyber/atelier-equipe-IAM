// Page motion without any dependency. Bars, stars and fades are CSS (style.css);
// this file only counts numbers up from 0 to their displayed value.
// Nothing moves when the user asked the system to reduce motion.

const counted = ".metric dd:not(.metric-detail), .weights dd, .data-check, [data-count]"
const numberPattern = /\d[\d,]*(?:\.\d+)?/g
const duration = 900

export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches

const easeOut = (t: number) => 1 - (1 - t) ** 3

// Rebuilds "1,234.5%" with the same grouping and number of decimals as the original text.
export function format(value: number, sample: string) {
  const decimals = sample.split(".")[1]?.length ?? 0
  const text = value.toFixed(decimals)
  if (!sample.includes(",")) return text
  const [whole, fraction] = text.split(".")
  return whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (fraction ? "." + fraction : "")
}

export function countUp(root: ParentNode) {
  if (reducedMotion()) return
  const nodes: { node: Text, final: string, parts: string[], numbers: number[] }[] = []
  for (const element of root.querySelectorAll(counted)) {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
      const final = node.data
      const matches = final.match(numberPattern)
      if (!matches) continue
      nodes.push({ node, final, parts: final.split(numberPattern), numbers: matches.map((m) => Number(m.replace(/,/g, ""))) })
    }
  }
  if (!nodes.length) return
  const samples = nodes.map(({ final }) => final.match(numberPattern)!)
  const start = performance.now()
  const frame = (now: number) => {
    const progress = Math.min(1, (now - start) / duration)
    nodes.forEach(({ node, final, parts, numbers }, index) => {
      if (!node.isConnected) return
      node.data = progress === 1 ? final
        : parts.map((part, i) => i < numbers.length ? part + format(numbers[i]! * easeOut(progress), samples[index]![i]!) : part).join("")
    })
    if (progress < 1) requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}

// Negative bars of the kit's diverging chart grow from the centre line towards the left.
export function orientBars(root: ParentNode) {
  root.querySelectorAll<HTMLElement>(".diverging-track i").forEach((bar) => {
    if (parseFloat(bar.style.left) < 50) bar.style.transformOrigin = "right center"
  })
}
