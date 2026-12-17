// Node 24 checks the data of the company sheet (frontend/analysis/sheet.ts) on the real portfolio and on the
// fictional DEMO_D, whose score is suspended.
import assert from "node:assert/strict"
import { examinedSection, missingProofs, pillarSheets } from "../frontend/analysis/sheet.ts"
import { loadDigitalLens, loadReferenceWeights } from "../frontend/shared/api.ts"

globalThis.document = { baseURI: process.argv[2] + "index.html#company" }

const lens = await loadDigitalLens("portfolio")
const weights = await loadReferenceWeights()
const sheetsOf = (source, id) => pillarSheets(source.getCurrentScore(id), source.getIndicators(id), source.getEvidence(id))

// Expected scores: 96 and 94 asked by the methodology owner; 74 is 35 + 3 + 15 + 9 + 12.
for (const [id, expected] of [["SU.PA", 96], ["PRY.MI", 94], ["PWR", 74]]) {
  assert.equal(lens.getCurrentScore(id).globalScore, expected)
  assert.ok(sheetsOf(lens, id).every(sheet => !sheet.simulated), `${id} rests on real evidence`)
}

for (const { issuerId } of lens.getCompanies()) {
  for (const sheet of sheetsOf(lens, issuerId)) {
    const { score } = sheet
    // Official weights, and points = weight × stars ÷ 5.
    assert.equal(score.weightPct, weights[sheet.pillar])
    assert.ok(Math.abs(score.contributionPoints - weights[sheet.pillar] * score.effectiveStars / 5) < 1e-9)
    // "based on X of 5 answers" is the count of the scoring engine.
    const counted = score.justification.match(/^(\d) réponses sur (\d)/)
    assert.equal(sheet.questions.length > 0, counted !== null)
    if (counted) assert.deepEqual([sheet.answers, sheet.questions.length], counted.slice(1).map(Number), issuerId)
    assert.doesNotMatch(sheet.justification, /(res|inn|dig)_q/, "no technical code on the page")
    // A simulated pillar never claims an annual report as its source.
    if (sheet.simulated) assert.ok(!sheet.justification.includes("annual report"))
    // The whole sheet is in English, the sentences of the engine included.
    assert.doesNotMatch(sheet.justification, /[éèÉ«]|réponse|Marge| dette| oui| non\b|Source :/)
  }
}

// Schneider: the margin of the annual report (18.7 %) is not the one behind the stars (16.69 %, universe.csv).
const finance = sheetsOf(lens, "SU.PA").find(sheet => sheet.pillar === "financialStrength")
assert.ok(finance.figures.every(row => !row.used))
assert.deepEqual(finance.otherEvidence.map(proof => proof.evidenceId), ["EV_UNIVERSE_SU.PA"])

// A suspended score lists what is missing. Nothing is missing on an evaluated company.
assert.deepEqual(missingProofs(sheetsOf(lens, "SU.PA")), [])
const demo = await loadDigitalLens("demo")
assert.deepEqual(missingProofs(sheetsOf(demo, "DEMO_D")).map(gap => gap.pillar), ["Financial strength"])

// A checklist without enough answers lists its unanswered questions.
const score = structuredClone(lens.getCurrentScore("PRY.MI"))
Object.assign(score.pillars.resilience, { status: "missingEvidence", effectiveStars: null, contributionPoints: null })
const [gap] = missingProofs(pillarSheets(score, lens.getIndicators("PRY.MI"), lens.getEvidence("PRY.MI")))
assert.deepEqual(gap.items, ["Strong order backlog (backlog ÷ annual revenue ≥ 1)"])

// "No" established by an absence names the examined section; a "no" proved by a figure stays a plain "no".
const absences = id => Object.fromEntries(sheetsOf(lens, id).flatMap(sheet => sheet.questions)
  .filter(row => row.indicator?.value === "no").map(row => [row.indicator.metric, examinedSection(row)]))
assert.deepEqual(absences("PWR"), {
  dig_q1_ai_production: "Item 1 – Business",
  dig_q2_measured_gain: "Item 7 – MD&A, Results of Operations",
  dig_q4_sells_digital: "Item 1 – Business (Overview and Segments)",
  dig_q5_in_strategy: "Item 1 – Business, Overview",
  res_q2_no_region_50pct: null,
  res_q5_commodity_hedge: "Item 7A – Quantitative and Qualitative Disclosures About Market Risk",
})
assert.deepEqual(absences("SU.PA"), { res_q4_backlog_1y: null })
assert.ok(Object.values(absences("US6200763075")).every(section => section === null), "simulated answers examine no section")
assert.equal(lens.getCurrentScore("US6200763075").globalScore, 48)
