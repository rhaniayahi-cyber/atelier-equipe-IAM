import type { Issuer } from "../types.ts"
import { change, countryName, date, escape, quantity, webUrl } from "../format.ts"
import { metric } from "../view.ts"

export function renderIssuer(content: HTMLElement, issuer: Issuer) {
  const { news } = issuer
  const url = webUrl(news?.url ?? null)
  const metadata = [issuer.id, issuer.isin, issuer.sector, issuer.country && countryName(issuer.country)].filter(Boolean).join(" · ")
  const newsStory = news ? `
    <p class="news-title">${url ? `<a href="${url}" target="_blank" rel="noopener noreferrer">${escape(news.title)} <span aria-hidden="true">↗</span></a>` : escape(news.title)}</p>
    <p class="muted">${[news.publisher, news.date && date(news.date)].filter(Boolean).map((text) => escape(text!)).join(" · ")}</p>`
    : '<p class="muted">No news available.</p>'
  content.innerHTML = `
    <a class="back" href="#research">← Research</a>
    <div class="heading"><div><h1>${escape(issuer.name)}</h1><p>${escape(metadata)}</p></div></div>
    <dl class="metrics">
      ${metric("Last close", quantity(issuer.close, issuer.currency ?? ""), date(issuer.closeDate))}
      ${metric("1M return", change(issuer.return1m))}
      ${metric("1Y return", change(issuer.return1y))}
      ${metric("vs benchmark", change(issuer.vsBenchmark, "pts"), issuer.vsBenchmarkSince ? `Since ${date(issuer.vsBenchmarkSince)}` : "")}
    </dl>
    <div class="issuer-grid">
      <section class="panel" aria-labelledby="fundamentals-title">
        <header class="panel-header"><h2 id="fundamentals-title">Fundamentals</h2></header>
        <dl class="facts">
          ${metric("Market cap", quantity(issuer.marketCap, issuer.currency ?? "", false, true))}
          ${metric("EV / EBITDA", quantity(issuer.evToEbitda, "×"))}
          ${metric("Net debt / EBITDA", quantity(issuer.netDebtToEbitda, "×"))}
          ${metric("Revenue growth", change(issuer.revenueGrowth))}
          ${metric("Operating margin", quantity(issuer.operatingMargin, "%"))}
          ${metric("Benchmark weight", quantity(issuer.benchmarkWeight, "%"))}
          ${metric("Simulated portfolio weight", quantity(issuer.fundWeight ?? "0", "%"))}
        </dl>
      </section>
      <section class="panel news"><h2>Latest news</h2>${newsStory}</section>
    </div>`
}
