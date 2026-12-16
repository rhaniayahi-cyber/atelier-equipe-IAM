// Shared helpers for the Macro agent, the AI score and the expected return (docs/ai-and-return.md).
// Pure functions that return text or HTML: the Dashboard uses them, and the company sheet can reuse them.
// Values are read as provided by api/digitallens-ai.json and api/digitallens-macro.json, never recalculated.
import { date, escape, quantity } from "../format.ts"
import { wholeScore } from "./display.ts"
import type { AiProfile, DataOrigin, MacroRate, MacroSnapshot, Quadrant } from "./types.ts"

// A rate older than this is flagged "Stale" (the €STR is published every business day).
export const STALE_AFTER_DAYS = 7

const rateFormat = new Intl.NumberFormat("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 3 })
export const ratePct = (value: number) => `${rateFormat.format(value)}%`

export const quadrantLabels: Record<Quadrant, string> = {
  opportunity: "Opportunity",
  pricedIn: "Priced in",
  bubbleRisk: "Bubble risk",
  outsideTheme: "Outside the AI theme",
}

export const quadrantDetails: Record<Quadrant, string> = {
  opportunity: "Documented AI exposure that the market does not pay for yet",
  pricedIn: "Documented AI exposure, already moving with Big Tech",
  bubbleRisk: "Moves like an AI stock without evidence of AI exposure",
  outsideTheme: "Little AI exposure and little sensitivity to Big Tech",
}

// Small "sim" marker after a value that rests on simulated data. Nothing for real values.
export const originMarker = (origin: DataOrigin | null) => origin === "simulated"
  ? '<span class="origin-marker" title="Simulated value, for demonstration only">sim</span>'
  : ""

// AI score out of 100, rounded to a whole number like the global score: "77/100", "1/100 · partial 2/3".
// A missing score is never 0: the cell shows "—" and aiScoreTitle gives the reason.
export function aiScoreText(profile: AiProfile | null) {
  if (!profile || profile.aiScore === null) return "—"
  const partial = profile.aiScorePartial
    ? ` <small class="ai-partial">· partial ${profile.aiScoreComponents}/3</small>` : ""
  return `${wholeScore(profile.aiScore)}<span class="out-of">/100</span>${partial}${originMarker(profile.aiScoreOrigin)}`
}

// Who produced the evidence behind an AI score: the AI agent (simulation) or the analyst (annual report).
export const aiScoreSource = (profile: AiProfile | null) => !profile || profile.aiScoreOrigin === null ? ""
  : profile.aiScoreOrigin === "simulated" ? "AI agent (simulation)" : "Analyst (annual report)"

// Reason shown in the tooltip of a missing value: the justification of the AI profile.
export const aiMissingReason = (profile: AiProfile | null) =>
  profile?.aiScoreJustification.trim() || "No AI profile for this company."

export const aiFactorText = (profile: AiProfile | null) => !profile || profile.aiFactor === null ? "—"
  : `${quantity(profile.aiFactor)}${originMarker(profile.aiFactorOrigin)}`

export const expectedReturnText = (profile: AiProfile | null) => !profile || profile.expectedReturnPct === null ? "—"
  : `${quantity(profile.expectedReturnPct, "%")}${originMarker(profile.expectedReturnOrigin)}`

// Tooltips of the three AI cells: what the value rests on, or why it is missing.
export const aiScoreTitle = (profile: AiProfile | null) =>
  profile && profile.aiScore !== null ? aiScoreSource(profile) : aiMissingReason(profile)
export const aiFactorTitle = (profile: AiProfile | null) =>
  profile && profile.aiFactor !== null ? "" : aiMissingReason(profile)
export const expectedReturnTitle = (profile: AiProfile | null) =>
  profile && profile.expectedReturnPct !== null ? returnRangeText(profile) : aiMissingReason(profile)

// Range of the expected return over the premium variants (3 %, 5 %, 7 %), for a tooltip or a sheet.
export function returnRangeText(profile: AiProfile | null) {
  const values = profile?.returnScenarios.filter(s => s.expectedReturnPct !== null) ?? []
  if (!values.length) return "—"
  return values.map(s => `${quantity(s.expectedReturnPct, "%")} at a ${quantity(s.premiumPct, "%")} premium`).join(" · ")
}

const days = (from: string, to: Date) => Math.floor((to.getTime() - Date.parse(from)) / 86_400_000)

// "fresh", "stale" (older than 7 days) or "unavailable" (no saved rate).
export function macroStatus(macro: MacroSnapshot | null, today = new Date()) {
  const riskFree = macro?.rates.find(r => r.seriesKey === macro.riskFreeSeries)
  if (!riskFree) return "unavailable" as const
  return days(riskFree.observedOn, today) > STALE_AFTER_DAYS ? "stale" as const : "fresh" as const
}

const rateItem = (rate: MacroRate, role: string) =>
  `<span class="macro-rate"><strong>${escape(rate.name)}</strong> ${ratePct(rate.valuePct)}
    <span class="muted">(${escape(date(rate.observedOn))}${role ? ` · ${escape(role)}` : ""})</span></span>`

// Banner of the ECB rates: the €STR (risk-free rate) and the deposit facility rate next to it.
export function macroBanner(macro: MacroSnapshot | null, today = new Date()) {
  const status = macroStatus(macro, today)
  if (status === "unavailable" || !macro) {
    return '<p class="macro-banner macro-unavailable" role="note"><strong>ECB rate unavailable</strong> — expected returns are not shown.</p>'
  }
  const riskFree = macro.rates.find(r => r.seriesKey === macro.riskFreeSeries)!
  const others = macro.rates.filter(r => r !== riskFree)
  return `
    <p class="macro-banner" role="note">
      ${rateItem(riskFree, "risk-free rate")}
      ${others.map(r => rateItem(r, "")).join("")}
      ${status === "stale" ? '<span class="macro-stale">Stale</span>' : ""}
      <span class="muted macro-source"><span class="agent-mention">by Macro agent · ECB</span> · Source: ${escape(macro.source)} · retrieved ${escape(date(macro.retrievedAt))}</span>
    </p>`
}
