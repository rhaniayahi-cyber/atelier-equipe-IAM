// Radar of the five pillars for two companies (task D2): SVG text, no dependency and no DOM.
// The centre is 0 star, so that 1 star stays visible. A pillar without stars has no point and no line:
// the outline is open there and the axis says "missing evidence".
import { escape } from "../format.ts"
import type { GapRow } from "./comparison.ts"

const WIDTH = 520
const HEIGHT = 400
const CENTRE = { x: WIDTH / 2, y: 212 }
const RADIUS = 140
const px = (value: number) => Math.round(value * 10) / 10

function point(index: number, total: number, stars: number) {
  const angle = -Math.PI / 2 + (2 * Math.PI * index) / total
  return { x: px(CENTRE.x + Math.cos(angle) * RADIUS * stars / 5), y: px(CENTRE.y + Math.sin(angle) * RADIUS * stars / 5) }
}

// Segments between neighbouring pillars that both have stars; closed and filled only when nothing is missing.
export function outline(stars: (number | null)[]) {
  const points = stars.map((value, i) => value === null ? null : point(i, stars.length, value))
  const at = (p: { x: number, y: number }) => `${p.x} ${p.y}`
  const complete = points.every((p) => p !== null)
  const line = points.map((from, i) => {
    const to = points[(i + 1) % points.length]
    return from && to ? `M${at(from)}L${at(to)}` : ""
  }).join("")
  return { points, line: complete ? `M${points.map((p) => at(p!)).join("L")}Z` : line, complete }
}

export function radarSvg(rows: GapRow[], names: [string, string]) {
  const total = rows.length
  const ring = (stars: number) => rows.map((_, i) => point(i, total, stars)).map((p) => `${p.x},${p.y}`).join(" ")
  const value = (stars: number | null) => stars === null ? "missing evidence" : `${stars} out of 5 stars`
  const grid = [1, 2, 3, 4, 5].map((stars) => `<polygon class="radar-grid" points="${ring(stars)}"/>`).join("")
    + rows.map((_, i) => { const p = point(i, total, 5); return `<line class="radar-grid" x1="${CENTRE.x}" y1="${CENTRE.y}" x2="${p.x}" y2="${p.y}"/>` }).join("")
    + [1, 2, 3, 4, 5].map((stars) => `<text class="radar-tick" x="${CENTRE.x + 5}" y="${point(0, total, stars).y + 11}">${stars}</text>`).join("")

  const series = (["a", "b"] as const).map((key) => {
    const { points, line, complete } = outline(rows.map((row) => row[key].stars))
    const dots = points.map((p) => !p ? "" : key === "a"
      ? `<circle class="radar-dot" cx="${p.x}" cy="${p.y}" r="6"/>`
      : `<rect class="radar-dot" x="${p.x - 4}" y="${p.y - 4}" width="8" height="8" transform="rotate(45 ${p.x} ${p.y})"/>`).join("")
    return `<g class="compare-${key}">${complete ? `<path class="radar-area" d="${line}"/>` : ""}<path class="radar-line" d="${line}"/>${dots}</g>`
  }).join("")

  const labels = rows.map((row, i) => {
    const p = point(i, total, 5.6)
    const anchor = Math.abs(p.x - CENTRE.x) < 1 ? "middle" : p.x > CENTRE.x ? "start" : "end"
    const y = i === 0 ? p.y - 16 : p.y
    const missing = [row.a, row.b].some((cell) => cell.stars === null)
    const short = (stars: number | null) => stars === null ? "missing" : String(stars)
    return `<text class="radar-label" x="${p.x}" y="${y}" text-anchor="${anchor}">${escape(row.name)}<tspan class="${missing ? "radar-missing" : "radar-value"}" x="${p.x}" dy="16">${short(row.a.stars)} vs ${short(row.b.stars)}</tspan></text>`
  }).join("")

  // One hover target per mark, larger than the mark; it names both companies because marks can overlap.
  const hits = rows.map((row, i) => {
    const title = `<title>${escape(`${row.name}\n${names[0]}: ${value(row.a.stars)}\n${names[1]}: ${value(row.b.stars)}`)}</title>`
    return [...new Set([row.a.stars, row.b.stars])].map((stars) => {
      if (stars === null) return ""
      const p = point(i, total, stars)
      return `<circle class="radar-hit" cx="${p.x}" cy="${p.y}" r="14">${title}</circle>`
    }).join("")
  }).join("")

  const description = rows.map((row) => `${row.name}: ${names[0]} ${value(row.a.stars)}, ${names[1]} ${value(row.b.stars)}`).join(". ")
  return `<svg class="radar-svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="${escape(`Radar of the five pillars. ${description}.`)}">${grid}${series}${labels}${hits}</svg>`
}
