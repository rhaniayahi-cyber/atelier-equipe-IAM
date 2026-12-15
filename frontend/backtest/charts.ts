// Pure building blocks of the Backtest page: CSV rows in, numbers and SVG text out.
// No fetch and no DOM here, so test/backtest-charts.mjs can run every function in Node.
// The CSV numbers are decimals (0.156 = 15.6 %); they are only multiplied by 100 when displayed.
import { escape } from "../format.ts"

export type Value = number | null
export type Row = Record<string, string>

// ---------- Reading the CSV ----------

// An empty cell stays null (for example the tracking error of the MSCI World itself): never 0.
export function toNumber(cell: string | undefined): Value {
  if (cell === undefined || cell.trim() === "") return null
  const number = Number(cell)
  return Number.isFinite(number) ? number : null
}

// First line = header. A missing column stops the page with a clear message instead of drawing zeros.
export function records(rows: string[][], file: string, required: string[]): Row[] {
  const [header, ...body] = rows
  const missing = required.filter((name) => !header?.includes(name))
  if (!header || missing.length) throw new Error(`${file}: missing column ${missing.join(", ") || "header"}`)
  return body.map((row) => Object.fromEntries(header.map((name, i) => [name, row[i] ?? ""])))
}

export const column = (rows: Row[], name: string) => rows.map((row) => toNumber(row[name]))

// ---------- Formatting (en-GB, like the rest of DigitalLens) ----------

const percentFormats = new Map<number, Intl.NumberFormat>()
const percentFormat = (digits: number) => {
  let format = percentFormats.get(digits)
  if (!format) {
    format = new Intl.NumberFormat("en-GB", { style: "percent", minimumFractionDigits: digits, maximumFractionDigits: digits })
    percentFormats.set(digits, format)
  }
  return format
}
const decimals = (digits: number) => new Intl.NumberFormat("en-GB", { minimumFractionDigits: digits, maximumFractionDigits: digits })
const ratioFormat = decimals(2)
const indexFormat = decimals(1)

// 0.156 -> "15.6%". The only place where a CSV decimal becomes a percentage.
export function percent(value: Value, digits = 1, signed = false) {
  if (value === null || !Number.isFinite(value)) return "—"
  const text = percentFormat(digits).format(value)
  return signed && value > 0 ? "+" + text : text
}
// Ratios with no unit (Sharpe, information ratio): 0.919983 -> "0.92".
export const ratio = (value: Value) => value === null ? "—" : ratioFormat.format(value)
// Net asset value, base 100: 564.0774 -> "564.1".
export const navIndex = (value: Value) => value === null ? "—" : indexFormat.format(value)

// ---------- Figures derived from the files (read, never recalculated) ----------

export interface KeyFigure { label: string, fund: string, detail: string }

const keyFigureSpecs: { metric: string, label: string, format: (value: Value) => string }[] = [
  { metric: "annualized_return", label: "Annualized return", format: (v) => percent(v) },
  { metric: "annualized_volatility", label: "Annualized volatility", format: (v) => percent(v) },
  { metric: "max_drawdown", label: "Maximum drawdown", format: (v) => percent(v) },
  { metric: "sharpe_estr", label: "Sharpe ratio (€STR)", format: ratio },
  { metric: "tracking_error", label: "Tracking error vs MSCI World", format: (v) => percent(v) },
  { metric: "information_ratio", label: "Information ratio", format: ratio },
]

// One tile per metric: the fund in large, the unhedged fund and the MSCI World underneath when they apply.
export function keyFigures(rows: Row[]): KeyFigure[] {
  return keyFigureSpecs.map(({ metric, label, format }) => {
    const row = rows.find((item) => item.metric === metric)
    if (!row) throw new Error(`key_metrics.csv: missing metric ${metric}`)
    const msci = toNumber(row.msci_world)
    const detail = [`Unhedged ${format(toNumber(row.fund_unhedged))}`, msci === null ? "" : `MSCI World ${format(msci)}`]
    return { label, fund: format(toNumber(row.fund)), detail: detail.filter(Boolean).join(" · ") }
  })
}

// hedge_monthly.csv starts one month after nav_monthly.csv (no return in the base month):
// match by month, never by row number. true = futures hedge held during that month.
export function hedgedMonths(months: string[], hedge: Row[]) {
  const byMonth = new Map(hedge.map((row) => [row.month, toNumber(row.hedge_notional_pct_nav)]))
  return months.map((month) => byMonth.get(month) ?? null)
}

export interface Position { id: string, company: string, pocket: string, country: string, weight: number }

export function topPositions(rows: Row[], count = 10): Position[] {
  return rows
    .map((row) => ({ id: row.id!, company: row.company!, pocket: row.pocket!, country: row.country!, weight: toNumber(row.weight) ?? 0 }))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, count)
}

// ---------- Scales ----------

// Round tick values (steps of 1, 2, 2.5 or 5 times a power of ten) that cover [min, max].
export function niceTicks(min: number, max: number, target = 5) {
  if (max <= min) max = min + 1
  const raw = (max - min) / target
  const magnitude = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= raw)!
  const start = Math.floor(min / step + 1e-9)
  const end = Math.ceil(max / step - 1e-9)
  const ticks: number[] = []
  for (let k = start; k <= end; k++) ticks.push(Number((k * step).toPrecision(12)))
  return ticks
}

export const scale = (d0: number, d1: number, r0: number, r1: number) =>
  (value: number) => d1 === d0 ? r0 : r0 + (value - d0) / (d1 - d0) * (r1 - r0)

const px = (value: number) => Number(value.toFixed(1))

// A bar with a 4px rounded data end and a square end on the baseline (vertical or horizontal).
export function barPath(x: number, y: number, w: number, h: number, roundedEnd: "top" | "bottom" | "left" | "right") {
  if (w <= 0 || h <= 0) return ""
  const r = Math.min(4, w / 2, h / 2)
  const [a, b, c, d] = [px(x), px(y), px(x + w), px(y + h)]
  switch (roundedEnd) {
    case "top": return `M${a},${d}V${b + r}Q${a},${b} ${a + r},${b}H${c - r}Q${c},${b} ${c},${b + r}V${d}Z`
    case "bottom": return `M${a},${b}V${d - r}Q${a},${d} ${a + r},${d}H${c - r}Q${c},${d} ${c},${d - r}V${b}Z`
    case "left": return `M${c},${b}H${a + r}Q${a},${b} ${a},${b + r}V${d - r}Q${a},${d} ${a + r},${d}H${c}Z`
    case "right": return `M${a},${b}H${c - r}Q${c},${b} ${c},${b + r}V${d - r}Q${c},${d} ${c - r},${d}H${a}Z`
  }
}

// ---------- Line chart (net asset value, drawdown) ----------

export interface LineSeries { key: string, label: string, values: Value[], wash?: boolean, endLabel?: boolean }

export interface LineChartOptions {
  title: string
  width: number
  height: number
  months: string[]
  series: LineSeries[]
  format: (value: number) => string
  includeZero?: boolean
  reference?: { value: number, label: string }
  bands?: boolean[] // shaded columns behind the lines, month by month
  marker?: { series: string, index: number, label: string }
}

export interface LineChart {
  svg: string
  plot: { left: number, right: number, top: number, bottom: number }
  x: (index: number) => number
  y: (value: number) => number
  indexAt: (pixel: number) => number
}

// Year labels at least 44px apart: every year, or every 2, 3 or 5 years on narrow screens.
function yearTicks(months: string[], x: (i: number) => number) {
  const januaries = months.flatMap((month, i) => month.endsWith("-01") ? [i] : [])
  const yearWidth = januaries.length > 1 ? x(januaries[1]!) - x(januaries[0]!) : Infinity
  const every = [1, 2, 3, 5, 10].find((n) => n * yearWidth >= 44) ?? 10
  return januaries.filter((i) => Number(months[i]!.slice(0, 4)) % every === 0)
}

// Consecutive true months become one rectangle; month i covers the segment from point i-1 to point i.
export function bandRuns(bands: boolean[]) {
  const runs: [number, number][] = []
  bands.forEach((on, i) => {
    if (!on) return
    const last = runs.at(-1)
    if (last && last[1] === i - 1) last[1] = i
    else runs.push([i, i])
  })
  return runs
}

export function linePath(values: Value[], x: (i: number) => number, y: (v: number) => number) {
  let path = ""
  let pen = false
  values.forEach((value, i) => {
    if (value === null) { pen = false; return }
    path += `${pen ? "L" : "M"}${px(x(i))},${px(y(value))}`
    pen = true
  })
  return path
}

export function lineChart(options: LineChartOptions): LineChart {
  const { width, height, months, series, format } = options
  const all = series.flatMap((s) => s.values).filter((v): v is number => v !== null)
  if (options.reference) all.push(options.reference.value)
  if (options.includeZero) all.push(0)
  const ticks = niceTicks(Math.min(...all), Math.max(...all))
  const labelWidth = Math.max(...ticks.map((t) => format(t).length)) * 7 + 10
  const endWidth = series.some((s) => s.endLabel) ? 48 : 12
  const plot = { left: labelWidth, right: width - endWidth, top: 10, bottom: height - 26 }
  const last = Math.max(1, months.length - 1)
  const x = scale(0, last, plot.left, plot.right)
  const y = scale(ticks[0]!, ticks.at(-1)!, plot.bottom, plot.top)
  const indexAt = (pixel: number) => Math.round(Math.min(last, Math.max(0, (pixel - plot.left) / (plot.right - plot.left) * last)))

  const bands = bandRuns(options.bands ?? []).map(([a, b]) => {
    const x0 = x(Math.max(0, a - 1))
    return `<rect class="chart-band" x="${px(x0)}" y="${plot.top}" width="${px(Math.max(1, x(b) - x0))}" height="${plot.bottom - plot.top}"/>`
  }).join("")
  const grid = ticks.map((t) => `
    <line class="chart-grid${t === 0 ? " chart-baseline" : ""}" x1="${plot.left}" x2="${plot.right}" y1="${px(y(t))}" y2="${px(y(t))}"/>
    <text class="chart-tick" x="${plot.left - 8}" y="${px(y(t))}" text-anchor="end" dominant-baseline="middle">${escape(format(t))}</text>`).join("")
  const years = yearTicks(months, x).map((i) => `
    <line class="chart-axis" x1="${px(x(i))}" x2="${px(x(i))}" y1="${plot.bottom}" y2="${plot.bottom + 4}"/>
    <text class="chart-tick" x="${px(x(i))}" y="${plot.bottom + 18}" text-anchor="middle">${months[i]!.slice(0, 4)}</text>`).join("")
  const reference = options.reference ? `
    <line class="chart-reference" x1="${plot.left}" x2="${plot.right}" y1="${px(y(options.reference.value))}" y2="${px(y(options.reference.value))}"/>
    <text class="chart-note" x="${plot.right}" y="${px(y(options.reference.value)) + 6}" text-anchor="end" dominant-baseline="hanging">${escape(options.reference.label)}</text>` : ""
  // Drawn last first, so the fund (first series) sits on top.
  const lines = [...series].reverse().map((s) => {
    const path = linePath(s.values, x, y)
    const wash = s.wash ? `<path class="chart-wash mark-${s.key}" d="${path}V${px(y(Math.max(ticks[0]!, Math.min(0, ticks.at(-1)!))))}H${px(x(0))}Z"/>` : ""
    return `${wash}<path class="chart-line mark-${s.key}" d="${path}"/>`
  }).join("")
  const ends = series.filter((s) => s.endLabel).map((s) => {
    const i = s.values.findLastIndex((v) => v !== null)
    if (i < 0) return ""
    const value = s.values[i]!
    return `<circle class="chart-dot mark-${s.key}" cx="${px(x(i))}" cy="${px(y(value))}" r="4"/>
      <text class="chart-label" x="${px(x(i)) + 8}" y="${px(y(value))}" dominant-baseline="middle">${escape(format(value))}</text>`
  }).join("")
  let marker = ""
  if (options.marker) {
    const s = series.find((item) => item.key === options.marker!.series)
    const value = s?.values[options.marker.index]
    if (s && value !== null && value !== undefined) {
      const mx = px(x(options.marker.index))
      const my = px(y(value))
      const anchor = mx > (plot.left + plot.right) / 2 ? "end" : "start"
      marker = `<circle class="chart-dot mark-${s.key}" cx="${mx}" cy="${my}" r="4"/>
        <text class="chart-label" x="${anchor === "end" ? mx - 8 : mx + 8}" y="${my + 4}" text-anchor="${anchor}" dominant-baseline="hanging">${escape(options.marker.label)}</text>`
    }
  }
  const crosshair = `<g class="chart-crosshair" visibility="hidden">
      <line class="chart-cursor" x1="0" x2="0" y1="${plot.top}" y2="${plot.bottom}"/>
      ${series.map((s) => `<circle class="chart-dot mark-${s.key}" data-key="${escape(s.key)}" r="4"/>`).join("")}
    </g>`
  const svg = `<svg class="chart-svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escape(options.title)}">
    ${bands}${grid}${reference}
    <line class="chart-axis" x1="${plot.left}" x2="${plot.right}" y1="${plot.bottom}" y2="${plot.bottom}"/>
    ${years}${lines}${marker}${ends}${crosshair}
    <rect class="chart-hit" x="${plot.left}" y="${plot.top}" width="${plot.right - plot.left}" height="${plot.bottom - plot.top}"/>
  </svg>`
  return { svg, plot, x, y, indexAt }
}

// ---------- Column chart (calendar returns) ----------

export interface BarSeries { key: string, label: string, values: Value[] }

export function columnChart(options: { title: string, width: number, height: number, categories: string[], series: BarSeries[] }) {
  const { width, height, categories, series } = options
  const all = series.flatMap((s) => s.values).filter((v): v is number => v !== null)
  const ticks = niceTicks(Math.min(0, ...all), Math.max(0, ...all))
  const format = (v: number) => percent(v, 0)
  const labelWidth = Math.max(...ticks.map((t) => format(t).length)) * 7 + 10
  const plot = { left: labelWidth, right: width - 4, top: 10, bottom: height - 26 }
  const y = scale(ticks[0]!, ticks.at(-1)!, plot.bottom, plot.top)
  const band = (plot.right - plot.left) / categories.length
  const gap = 2
  const barWidth = Math.max(2, Math.min(24, (band * 0.78 - gap * (series.length - 1)) / series.length))
  const groupWidth = barWidth * series.length + gap * (series.length - 1)
  const zero = y(0)
  const grid = ticks.map((t) => `
    <line class="chart-grid${t === 0 ? " chart-baseline" : ""}" x1="${plot.left}" x2="${plot.right}" y1="${px(y(t))}" y2="${px(y(t))}"/>
    <text class="chart-tick" x="${plot.left - 8}" y="${px(y(t))}" text-anchor="end" dominant-baseline="middle">${escape(format(t))}</text>`).join("")
  // Category labels thin out on narrow screens (at least 34px apart), counted from the last one,
  // so the most recent year (possibly partial, "2026*") is always labelled.
  const every = Math.max(1, Math.ceil(34 / band))
  const shown = (c: number) => (categories.length - 1 - c) % every === 0
  const bars = categories.map((category, c) => {
    const left = plot.left + c * band + (band - groupWidth) / 2
    const marks = series.map((s, k) => {
      const value = s.values[c]
      if (value === null || value === undefined) return ""
      const top = Math.min(y(value), zero)
      const tip = `${s.label}, ${category}: ${percent(value, 1, true)}`
      return `<path class="chart-bar mark-${s.key}" d="${barPath(left + k * (barWidth + gap), top, barWidth, Math.abs(y(value) - zero), value >= 0 ? "top" : "bottom")}"><title>${escape(tip)}</title></path>`
    }).join("")
    const label = shown(c)
      ? `<text class="chart-tick" x="${px(plot.left + (c + 0.5) * band)}" y="${plot.bottom + 18}" text-anchor="middle">${escape(category)}</text>` : ""
    return marks + label
  }).join("")
  return `<svg class="chart-svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escape(options.title)}">
    ${grid}${bars}
  </svg>`
}

// ---------- Horizontal bars (stress tests: every value is a loss, bars grow left from 0) ----------

export interface StressGroup { label: string, values: Record<string, Value> }

export function lossBars(options: { title: string, width: number, groups: StressGroup[], series: { key: string, label: string }[], labelled: string }) {
  const { width, groups, series } = options
  const all = groups.flatMap((g) => Object.values(g.values)).filter((v): v is number => v !== null)
  const ticks = niceTicks(Math.min(0, ...all), 0, 4)
  const plot = { left: 52, right: width - 8 }
  const x = scale(ticks[0]!, 0, plot.left, plot.right)
  const barHeight = 12
  const gap = 2
  let top = 0
  const rows = groups.map((group) => {
    const present = series.filter((s) => group.values[s.key] !== null && group.values[s.key] !== undefined)
    let row = `<text class="chart-group" x="0" y="${top + 14}">${escape(group.label)}</text>`
    top += 24
    for (const s of present) {
      const value = group.values[s.key]!
      const left = x(value)
      const tip = `${s.label}, ${group.label}: ${percent(value)}`
      row += `<path class="chart-bar mark-${s.key}" d="${barPath(left, top, plot.right - left, barHeight, "left")}"><title>${escape(tip)}</title></path>`
      if (s.key === options.labelled) row += `<text class="chart-label" x="${px(left - 6)}" y="${top + barHeight / 2}" text-anchor="end" dominant-baseline="middle">${escape(percent(value))}</text>`
      top += barHeight + gap
    }
    top += 12
    return row
  }).join("")
  const height = top + 22
  const grid = ticks.map((t) => `
    <line class="chart-grid${t === 0 ? " chart-baseline" : ""}" x1="${px(x(t))}" x2="${px(x(t))}" y1="0" y2="${top - 8}"/>
    <text class="chart-tick" x="${px(x(t))}" y="${top + 8}" text-anchor="middle">${escape(percent(t, 0))}</text>`).join("")
  return `<svg class="chart-svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escape(options.title)}">
    ${grid}${rows}
  </svg>`
}

// ---------- Segmented bar (pockets: one whole split into parts) ----------

export interface Part { key: string, label: string, value: number }

export function segmentedBar(options: { title: string, width: number, parts: Part[] }) {
  const { width, parts } = options
  const total = parts.reduce((sum, part) => sum + Math.max(0, part.value), 0) || 1
  const gap = 2
  const usable = width - gap * (parts.length - 1)
  let left = 0
  const blocks = parts.map((part) => {
    const w = Math.max(0, part.value) / total * usable
    if (w === 0) return ""
    const text = percent(part.value)
    const fits = text.length * 7 + 12 <= w
    const block = `<rect class="chart-segment mark-${part.key}" x="${px(left)}" y="0" width="${px(w)}" height="28" rx="4"><title>${escape(`${part.label}: ${text}`)}</title></rect>
      ${fits ? `<text class="chart-inside mark-${part.key}" x="${px(left + 8)}" y="14" dominant-baseline="middle">${escape(text)}</text>` : ""}`
    left += w + gap
    return block
  }).join("")
  return `<svg class="chart-svg" width="${width}" height="28" viewBox="0 0 ${width} 28" role="img" aria-label="${escape(options.title)}">${blocks}</svg>`
}

// Thin bar beside each weight of the top 10, on a common scale (the largest weight fills it).
export const weightBar = (value: number, max: number) =>
  `<svg class="weight-bar" width="64" height="6" viewBox="0 0 64 6" aria-hidden="true"><rect x="0" y="0" width="64" height="6" rx="3" class="weight-track"/><rect x="0" y="0" width="${px(Math.max(2, value / (max || 1) * 64))}" height="6" rx="3" class="weight-fill"/></svg>`
