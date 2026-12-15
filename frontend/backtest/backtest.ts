import "./backtest.css"
import { countryName, escape } from "../format.ts"
import { loadBacktestFile } from "../shared/api.ts"
import { heading } from "../shared/ui.ts"
import { metric } from "../view.ts"
import {
  column, columnChart, hedgedMonths, keyFigures, lineChart, lossBars, navIndex, percent, records, segmentedBar,
  topPositions, weightBar, type LineChart, type LineSeries, type Value,
} from "./charts.ts"

// Validated results of the fund backtest, shown read-only.
// These results never feed a DigitalLens calculation, and no DigitalLens score changes them.
// Every CSV number is a decimal (0.156 = 15.6 %); charts.ts turns it into a percentage only for display.

const labels: Record<string, string> = {
  fund: "Fund (with hedge)",
  fund_unhedged: "Fund without hedge",
  msci_world: "MSCI World (net, EUR)",
  nasdaq100_eur: "Nasdaq-100 (EUR)",
}
const fundSeries = ["fund", "fund_unhedged", "msci_world"]
// Pocket targets: data/backtest/LISEZMOI.md ("les cibles sont 45/45/10").
const pocketTargets: Record<string, number> = { Core: 0.45, Satellite: 0.45, Startup: 0.10 }
const monthName = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" })
const monthLabel = (month: string) => Number.isFinite(Date.parse(month + "-01")) ? monthName.format(new Date(month + "-01")) : month

async function load(name: Parameters<typeof loadBacktestFile>[0], required: string[]) {
  return records(await loadBacktestFile(name), name, required)
}

// ---------- Small HTML pieces ----------

const legend = (keys: string[], extra = "") => `
  <ul class="chart-legend">
    ${keys.map((key) => `<li><i class="key mark-${key}" aria-hidden="true"></i>${escape(labels[key] ?? key)}</li>`).join("")}${extra}
  </ul>`

const panel = (id: string, title: string, unit: string, body: string) => `
  <section class="panel backtest-section" aria-labelledby="${id}-title">
    <header class="panel-heading backtest-heading"><h2 id="${id}-title">${escape(title)}</h2><span class="unit">${escape(unit)}</span></header>
    ${body}
  </section>`

// The table view: every value of the chart, for screen readers and for anyone who wants the exact numbers.
function dataTable(caption: string, head: string[], rows: string[][]) {
  return `
    <details class="chart-table">
      <summary>Show the data table</summary>
      <div class="table-scroll" tabindex="0" role="region" aria-label="${escape(caption)}">
        <table>
          <caption class="visually-hidden">${escape(caption)}</caption>
          <thead><tr>${head.map((h, i) => `<th scope="col"${i ? ' class="number"' : ""}>${escape(h)}</th>`).join("")}</tr></thead>
          <tbody>${rows.map(([first, ...rest]) => `<tr><th scope="row">${escape(first ?? "")}</th>${rest.map((cell) => `<td class="number">${escape(cell)}</td>`).join("")}</tr>`).join("")}</tbody>
        </table>
      </div>
    </details>`
}

// ---------- Drawing at the real width ----------

// The page is built before it is on screen: each chart is drawn once its box has a width,
// then again when that width changes, so SVG text always stays at its real size.
function whenSized(container: HTMLElement, draw: (width: number) => void) {
  let drawn = 0
  const observer = new ResizeObserver(() => {
    if (!container.isConnected) { observer.disconnect(); return }
    const width = Math.floor(container.clientWidth)
    if (width > 0 && width !== drawn) { drawn = width; draw(width) }
  })
  observer.observe(container)
}

// Line charts get a crosshair and a tooltip for the month under the pointer.
function mountLine(container: HTMLElement, build: (width: number) => LineChart, series: LineSeries[], tip: (index: number) => string) {
  let chart: LineChart | undefined
  const tooltip = document.createElement("div")
  tooltip.className = "chart-tooltip"
  tooltip.hidden = true
  whenSized(container, (width) => {
    chart = build(width)
    container.innerHTML = chart.svg
    container.append(tooltip)
  })
  const hide = () => {
    tooltip.hidden = true
    container.querySelector(".chart-crosshair")?.setAttribute("visibility", "hidden")
  }
  container.addEventListener("pointerleave", hide)
  container.addEventListener("pointermove", (event) => {
    const svg = container.querySelector("svg")
    if (!chart || !svg) return
    const box = svg.getBoundingClientRect()
    const pointerX = event.clientX - box.left
    const pointerY = event.clientY - box.top
    const { plot } = chart
    if (pointerX < plot.left - 8 || pointerX > plot.right + 8 || pointerY < plot.top || pointerY > plot.bottom) return hide()
    const index = chart.indexAt(pointerX)
    const x = chart.x(index)
    const cross = svg.querySelector(".chart-crosshair")!
    cross.setAttribute("visibility", "visible")
    const cursor = cross.querySelector(".chart-cursor")!
    cursor.setAttribute("x1", String(x))
    cursor.setAttribute("x2", String(x))
    for (const dot of cross.querySelectorAll<SVGCircleElement>("circle")) {
      const value = series.find((s) => s.key === dot.dataset.key)?.values[index]
      dot.setAttribute("visibility", value === null || value === undefined ? "hidden" : "visible")
      if (value !== null && value !== undefined) {
        dot.setAttribute("cx", String(x))
        dot.setAttribute("cy", String(chart.y(value)))
      }
    }
    tooltip.innerHTML = tip(index)
    tooltip.hidden = false
    const flip = x > (plot.left + plot.right) / 2
    tooltip.style.left = flip ? "" : `${x + 14}px`
    tooltip.style.right = flip ? `${box.width - x + 14}px` : ""
    tooltip.style.top = `${plot.top}px`
  })
}

const tooltipRows = (series: LineSeries[], index: number, format: (value: Value) => string) =>
  series.map((s) => `<li><i class="key mark-${s.key}" aria-hidden="true"></i><span>${escape(s.label)}</span><b>${escape(format(s.values[index] ?? null))}</b></li>`).join("")

// ---------- The page ----------

export async function renderBacktest(content: HTMLElement) {
  const [nav, hedge, metrics, calendar, drawdown, stress, hypothetical, pockets, positions] = await Promise.all([
    load("nav_monthly.csv", ["month", ...fundSeries]),
    load("hedge_monthly.csv", ["month", "hedge_notional_pct_nav"]),
    load("key_metrics.csv", ["metric", ...fundSeries]),
    load("calendar_returns.csv", ["year", ...fundSeries]),
    load("drawdown_monthly.csv", ["month", ...fundSeries]),
    load("stress_tests.csv", ["episode", ...fundSeries, "nasdaq100_eur"]),
    load("stress_hypothetical.csv", ["scenario", "fund", "fund_unhedged"]),
    load("pocket_weights_2026-11.csv", ["pocket", "weight"]),
    load("positions_2026-11.csv", ["id", "company", "pocket", "country", "weight"]),
  ])

  const months = nav.map((row) => row.month!)
  const first = months[0] ?? "—"
  const last = months.at(-1) ?? "—"
  const hedgeShare = hedgedMonths(months, hedge)
  const hedgedCount = hedgeShare.filter((v) => v !== null && v > 0).length
  const navSeries: LineSeries[] = fundSeries.map((key) => ({ key, label: labels[key]!, values: column(nav, key), endLabel: true }))
  const ddMonths = drawdown.map((row) => row.month!)
  const ddSeries: LineSeries[] = fundSeries.map((key) => ({ key, label: labels[key]!, values: column(drawdown, key), wash: key === "fund" }))
  const fundDd = ddSeries[0]!.values
  const trough = fundDd.reduce<number>((best, v, i) => v !== null && v < (fundDd[best] ?? 0) ? i : best, 0)
  // The last calendar year is partial when the data stops before December.
  const partialYear = last.endsWith("-12") ? null : last.slice(0, 4)
  const years = calendar.map((row) => row.year === partialYear ? `${row.year}*` : row.year!)
  const top = topPositions(positions)
  const topWeight = top.reduce((sum, p) => sum + p.weight, 0)
  const asOf = "30 Nov 2026"

  content.innerHTML = `
    ${heading("Backtest", "Validated results of the fund backtest: net asset value, risk, drawdowns, stress tests and holdings, shown read-only.")}
    <p class="performance-warning" role="note"><strong>Simulated performance</strong>
      Simulated performance of a fictitious fund — past performance is not a guide to future returns.</p>

    ${panel("nav", "Net asset value", `base 100 = ${monthLabel(first)} · EUR · net of fees`, `
      ${legend(fundSeries, `<li><i class="key key-band" aria-hidden="true"></i>Nasdaq-100 futures hedge active (${hedgedCount} months)</li>`)}
      <div class="chart" data-chart="nav"></div>
      ${dataTable("Net asset value by month, base 100", ["Month", ...fundSeries.map((k) => labels[k]!), "Hedge (% of NAV)"],
        months.map((month, i) => [month, ...navSeries.map((s) => navIndex(s.values[i] ?? null)), percent(hedgeShare[i] ?? null)]))}`)}

    <section class="backtest-section" aria-labelledby="figures-title">
      <h2 id="figures-title" class="backtest-subtitle">Key figures <span class="unit">${escape(monthLabel(first))} – ${escape(monthLabel(last))} · ${escape(metrics.find((r) => r.metric === "months")?.fund?.split(".")[0] ?? "—")} months</span></h2>
      <dl class="metrics backtest-metrics">
        ${keyFigures(metrics).map((figure) => metric(escape(figure.label), escape(figure.fund), escape(figure.detail))).join("")}
      </dl>
    </section>

    ${panel("calendar", "Calendar-year returns", "% per year · EUR · net of fees", `
      ${legend(fundSeries)}
      <div class="chart" data-chart="calendar"></div>
      ${partialYear ? `<p class="chart-note-text">* ${escape(partialYear)}: to the end of ${escape(monthLabel(last))}.</p>` : ""}
      ${dataTable("Calendar-year returns", ["Year", ...fundSeries.map((k) => labels[k]!)],
        calendar.map((row, i) => [years[i]!, ...fundSeries.map((k) => percent(column([row], k)[0] ?? null, 1, true))]))}`)}

    ${panel("drawdown", "Drawdown", "% below the previous peak · 0 = at a peak", `
      ${legend(fundSeries)}
      <div class="chart" data-chart="drawdown"></div>
      ${dataTable("Drawdown by month", ["Month", ...fundSeries.map((k) => labels[k]!)],
        ddMonths.map((month, i) => [month, ...ddSeries.map((s) => percent(s.values[i] ?? null))]))}`)}

    ${panel("stress", "Stress tests", "loss over the episode · %", `
      ${legend([...fundSeries, "nasdaq100_eur"])}
      <div class="chart" data-chart="stress"></div>
      <p class="chart-note-text">Hypothetical shock applied to the exposures at ${asOf}. Only the fund bars carry a label; hover a bar or open the table for the others.</p>
      ${dataTable("Stress tests", ["Episode", ...[...fundSeries, "nasdaq100_eur"].map((k) => labels[k]!)], [
        ...stress.map((row) => [row.episode!, ...[...fundSeries, "nasdaq100_eur"].map((k) => percent(column([row], k)[0] ?? null))]),
        ...hypothetical.map((row) => [row.scenario!, percent(column([row], "fund")[0] ?? null), percent(column([row], "fund_unhedged")[0] ?? null), "—", "—"]),
      ])}`)}

    <div class="backtest-grid">
      ${panel("pockets", "Pockets", `% of the fund · ${asOf}`, `
        <div class="chart" data-chart="pockets"></div>
        <ul class="pocket-list">
          ${pockets.map((row) => {
            const weight = column([row], "weight")[0] ?? null
            const target = pocketTargets[row.pocket!]
            const gap = weight !== null && target !== undefined ? ` · ${percent(weight - target, 1, true).replace("%", " pts")} vs target` : ""
            return `<li><i class="key mark-${escape(row.pocket!.toLowerCase())}" aria-hidden="true"></i><strong>${escape(row.pocket!)}</strong>
              <span class="number">${escape(percent(weight))}</span>
              <span class="muted">target ${escape(percent(target ?? null, 0))}${escape(gap)}</span></li>`
          }).join("")}
        </ul>`)}

      ${panel("top", "Top 10 positions", `% of the fund · ${asOf}`, `
        <p class="chart-note-text">The 10 largest of ${positions.length} positions, ${escape(percent(topWeight))} of the fund together.</p>
        <div class="table-scroll" tabindex="0" role="region" aria-labelledby="top-title">
          <table class="top-table">
            <thead><tr><th scope="col" class="number">#</th><th scope="col">Company</th><th scope="col">Pocket</th><th scope="col">Country</th><th scope="col" class="number">Weight</th></tr></thead>
            <tbody>${top.map((p, i) => `<tr>
              <td class="number">${i + 1}</td>
              <th scope="row">${escape(p.company)}</th>
              <td>${escape(p.pocket)}</td>
              <td>${escape(countryName(p.country))}</td>
              <td class="number"><span class="weight">${weightBar(p.weight, top[0]?.weight ?? 0)}${escape(percent(p.weight))}</span></td>
            </tr>`).join("")}</tbody>
          </table>
        </div>`)}
    </div>

    <p class="backtest-source">Source: api/backtest/*.csv (validated backtest export, see data/backtest/LISEZMOI.md) ·
      ${escape(first)} to ${escape(last)} · EUR, without currency hedging, net of 1% a year in fees and 15 basis points per trade.</p>`

  const chart = (name: string) => content.querySelector<HTMLElement>(`[data-chart="${name}"]`)!

  mountLine(chart("nav"), (width) => lineChart({
    title: `Net asset value, base 100 in ${monthLabel(first)}, with the months of Nasdaq-100 futures hedge shaded`,
    width, height: 300, months, series: navSeries, format: (v) => Number.isInteger(v) ? String(v) : navIndex(v),
    includeZero: true, reference: { value: 100, label: "Base 100" },
    bands: hedgeShare.map((v) => v !== null && v > 0),
  }), navSeries, (i) => `<p>${escape(monthLabel(months[i]!))}</p><ul>${tooltipRows(navSeries, i, navIndex)}</ul>
    <p class="muted">${hedgeShare[i] ? `Hedge: ${escape(percent(hedgeShare[i]))} of NAV` : "No hedge"}</p>`)

  whenSized(chart("calendar"), (width) => {
    chart("calendar").innerHTML = columnChart({
      title: "Calendar-year returns of the fund, the fund without hedge and the MSCI World",
      width, height: 260, categories: years,
      series: fundSeries.map((key) => ({ key, label: labels[key]!, values: column(calendar, key) })),
    })
  })

  mountLine(chart("drawdown"), (width) => lineChart({
    title: "Drawdown from the previous peak, by month",
    width, height: 240, months: ddMonths, series: ddSeries, format: (v) => percent(v, 0), includeZero: true,
    marker: { series: "fund", index: trough, label: `Fund low ${percent(fundDd[trough] ?? null)} (${monthLabel(ddMonths[trough] ?? "")})` },
  }), ddSeries, (i) => `<p>${escape(monthLabel(ddMonths[i]!))}</p><ul>${tooltipRows(ddSeries, i, (v) => percent(v))}</ul>`)

  whenSized(chart("stress"), (width) => {
    chart("stress").innerHTML = lossBars({
      title: "Losses over three past episodes and one hypothetical shock",
      width, labelled: "fund",
      series: [...fundSeries, "nasdaq100_eur"].map((key) => ({ key, label: labels[key]! })),
      groups: [
        ...stress.map((row) => ({ label: row.episode!, values: Object.fromEntries([...fundSeries, "nasdaq100_eur"].map((k) => [k, column([row], k)[0] ?? null])) })),
        // "Nasdaq-100 -40% (exposures at 2026-11-30)": the date goes to the note under the chart.
        ...hypothetical.map((row) => ({ label: `Hypothetical: ${row.scenario!.replace(/\s*\(.*\)$/, "")}`, values: { fund: column([row], "fund")[0] ?? null, fund_unhedged: column([row], "fund_unhedged")[0] ?? null } })),
      ],
    })
  })

  whenSized(chart("pockets"), (width) => {
    chart("pockets").innerHTML = segmentedBar({
      title: "Weight of the Core, Satellite and Startup pockets",
      width, parts: pockets.map((row) => ({ key: row.pocket!.toLowerCase(), label: row.pocket!, value: column([row], "weight")[0] ?? 0 })),
    })
  })
}
