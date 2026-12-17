// Stars and origin badge shared by the company sheet and the comparison page. Pure functions that return HTML.
import { escape } from "../format.ts"
import type { Stars } from "../shared/types.ts"
import { originNames } from "./sheet.ts"

export const originBadge = (origin: keyof typeof originNames, title = "") =>
  `<span class="origin origin-${origin}"${title ? ` title="${escape(title)}"` : ""}>${originNames[origin]}</span>`

// Real or Simulated, for a whole company.
export const companyBadge = (simulated: boolean) => simulated
  ? originBadge("simulated", "At least one evidence record of this company is simulated")
  : originBadge("real", "No simulated evidence: published documents and the fund data set")

export const starsHtml = (stars: Stars | null) => stars === null
  ? '<span class="status status-missing">Missing evidence</span>'
  : `<span class="stars" role="img" aria-label="${stars} out of 5 stars">${
    [1, 2, 3, 4, 5].map((i) => `<span class="star${i > stars ? " star-off" : ""}" style="--i: ${i}">${i > stars ? "☆" : "★"}</span>`).join("")}</span>`
