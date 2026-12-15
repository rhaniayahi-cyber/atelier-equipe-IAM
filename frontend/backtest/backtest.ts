import "./backtest.css"
import { quantity } from "../format.ts"
import { loadBacktestFile } from "../shared/api.ts"
import { dataCheck, heading, underConstruction } from "../shared/ui.ts"

// Placeholder page for the validated backtest results, to be built by the backtest owner.
// Read-only: these results never feed a DigitalLens calculation, and no DigitalLens score changes them.
export async function renderBacktest(content: HTMLElement) {
  const [header, ...months] = await loadBacktestFile("nav_monthly.csv")
  const fund = header?.indexOf("fund") ?? -1
  const last = months.at(-1)
  const lastValue = last && fund >= 0 ? Number(last[fund]) : null
  content.innerHTML = `
    ${heading("Backtest", "Validated results of the fund backtest: net asset value, risk, drawdowns, hedging and holdings, shown read-only.")}
    <p class="performance-warning" role="note"><strong>Simulated performance</strong>
      Simulated performance of a fictitious fund — past performance is not a guide to future returns.</p>
    ${underConstruction("Backtest", "Net asset value against the MSCI World, key metrics, period and calendar returns, drawdowns, hedging, pocket and country weights, positions and stress tests.")}
    ${dataCheck(`nav_monthly.csv loaded: ${months.length} monthly values, last fund value ${quantity(lastValue)}.`)}
    <p class="backtest-source">Source: api/backtest/nav_monthly.csv · ${last ? `${months[0]?.[0]} to ${last[0]}` : "no data"} · base 100 at the start, in euros, net of fees.</p>`
}
