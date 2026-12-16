// Shared helpers for the News agent (backend/news.py). Pure functions that return HTML:
// the Dashboard uses them, and the company sheet can reuse them with getNews(id) from api.ts.
import { date, escape } from "../format.ts"
import type { NewsItem } from "./types.ts"

export const newsFeedLabel = (item: NewsItem) => item.feed === "rss" ? "Google News RSS" : "universe.csv"

// One headline: clickable title (new tab), source, date and the feed it came from. Never article text.
export function newsItemHtml(item: NewsItem, companyName?: string) {
  return `
    <li class="news-item">
      <a class="news-title" href="${escape(item.url)}" target="_blank" rel="noopener noreferrer">${escape(item.title)}</a>
      <span class="news-meta">${companyName ? `<strong>${escape(companyName)}</strong> · ` : ""}${escape(item.source)} ·
        <time datetime="${escape(item.publishedAt)}">${escape(date(item.publishedAt))}</time> ·
        <span class="muted">via ${escape(newsFeedLabel(item))}</span></span>
    </li>`
}

export function newsListHtml(items: NewsItem[], names: (id: string) => string | undefined = () => undefined) {
  return items.length
    ? `<ul class="news-list">${items.map((item) => newsItemHtml(item, names(item.issuerId))).join("")}</ul>`
    : '<p class="muted">No news saved yet. Run python3 -m backend.news --update.</p>'
}
