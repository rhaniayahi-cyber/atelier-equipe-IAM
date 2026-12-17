// Sensitivity of the scores to the pillar weights (task C3). Pure functions only: no DOM and no CSS import,
// so Node can test this file (test/methodology.mjs). Simulated weights stay in the page: nothing here writes
// config/pillar-weights.json, the official scores or the backtest.
import { profile, type Profile } from "../dashboard/metrics.ts"
import type { CompanyScore, Pillar, PillarWeights, Stars } from "../shared/types.ts"
import { pillars } from "../shared/ui.ts"
import { validateWeights } from "../shared/validate.ts"

// Removes binary noise only (0.1 + 0.2), far below any displayed digit. Scores are not rounded.
const clean = (value: number) => Math.round(value * 1e9) / 1e9

export const totalWeight = (weights: PillarWeights) => clean(pillars.reduce((sum, pillar) => sum + weights[pillar], 0))

// Why these weights cannot be used, null when they can. Same rule as the official configuration:
// five weights from 0 to 100 whose sum is exactly 100.
export function weightsProblem(weights: PillarWeights): string | null {
  if (pillars.some((pillar) => !Number.isFinite(weights[pillar]) || weights[pillar] < 0 || weights[pillar] > 100)) {
    return "Enter a weight from 0 to 100 for each pillar."
  }
  const gap = clean(totalWeight(weights) - 100)
  if (gap === 0) return null
  const points = `${Math.abs(gap)} point${Math.abs(gap) === 1 ? "" : "s"}`
  return `The weights add up to ${totalWeight(weights)}%, not 100%: ${gap > 0 ? "remove" : "add"} ${points}. Nothing is calculated.`
}

// The two scenarios move 5 points between thematic exposure and resilience; the other weights stay official.
const SHIFT = 5
const shifted = (reference: PillarWeights, points: number): PillarWeights => ({
  ...reference,
  thematicExposure: reference.thematicExposure + points,
  resilience: reference.resilience - points,
})
export const presets = (reference: PillarWeights) => [
  { name: "Reference", weights: { ...reference } },
  { name: "Theme", weights: shifted(reference, SHIFT) },
  { name: "Defensive", weights: shifted(reference, -SHIFT) },
]

export type PillarStars = Record<Pillar, Stars | null>
export const starsOf = (score: CompanyScore) =>
  Object.fromEntries(pillars.map((pillar) => [pillar, score.pillars[pillar].effectiveStars])) as PillarStars

// Sum of weight × stars ÷ 5. A pillar without stars suspends the score (null, never 0).
// Weights that do not add up to 100 are refused with an error.
export function scoreWith(stars: PillarStars, weights: PillarWeights): number | null {
  validateWeights(weights)
  let sum = 0
  for (const pillar of pillars) {
    const value = stars[pillar]
    if (value === null) return null
    sum += weights[pillar] * value
  }
  return clean(sum / 5)
}

export type Candidate = { id: string, name: string, stars: PillarStars, simulatedData: boolean }

export type Outcome = { score: number | null, rank: number | null, profile: Profile | null }
export type SensitivityRow = Candidate & {
  reference: Outcome
  simulated: Outcome
  deltaPoints: number | null
  rankChanged: boolean
  profileChanged: boolean
}

// Equal scores share the same rank: 80, 80, 73 gives 1, 1, 3. A suspended score has no rank.
function outcomes(candidates: Candidate[], weights: PillarWeights): Outcome[] {
  const scores = candidates.map((candidate) => scoreWith(candidate.stars, weights))
  return scores.map((score) => ({
    score,
    rank: score === null ? null : 1 + scores.filter((other) => other !== null && other > score).length,
    profile: profile(score),
  }))
}

// One row per company, in the order received: official weights against simulated weights.
export function compareWeights(candidates: Candidate[], reference: PillarWeights, weights: PillarWeights): SensitivityRow[] {
  const before = outcomes(candidates, reference)
  const after = outcomes(candidates, weights)
  return candidates.map((candidate, i) => {
    const [official, simulated] = [before[i]!, after[i]!]
    return {
      ...candidate, reference: official, simulated,
      deltaPoints: official.score === null || simulated.score === null ? null : clean(simulated.score - official.score),
      rankChanged: official.rank !== simulated.rank,
      profileChanged: official.profile !== simulated.profile,
    }
  })
}

export type ProfileChanges = { companies: number, up: number, down: number }

// Companies that change profile, real evidence and simulated data counted apart.
export function profileChanges(rows: SensitivityRow[]): { real: ProfileChanges, simulated: ProfileChanges } {
  const count = (group: SensitivityRow[]): ProfileChanges => {
    const changed = group.filter((row) => row.profileChanged)
    return {
      companies: group.length,
      up: changed.filter((row) => row.deltaPoints! > 0).length,
      down: changed.filter((row) => row.deltaPoints! < 0).length,
    }
  }
  return { real: count(rows.filter((row) => !row.simulatedData)), simulated: count(rows.filter((row) => row.simulatedData)) }
}
