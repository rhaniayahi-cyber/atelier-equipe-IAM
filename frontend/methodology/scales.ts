// Scales and texts of docs/methodology.md, in English for the Methodology page. Pure data, no DOM.
// The bounds mirror the constants of backend/scoring.py: test/test_methodology.py checks that both stay equal.
import type { Profile } from "../dashboard/metrics.ts"
import type { Pillar } from "../shared/types.ts"

// Lower bound included: each bound reached adds one star (debt: removes one).
export const EXPOSURE_BOUNDS = [10, 25, 50, 75]
export const MARGIN_BOUNDS = [5, 8, 12, 16]
export const DEBT_BOUNDS = [1, 2, 3, 4]
export const RD_THRESHOLD = 4
export const MIN_ANSWERS = 4

// Labels of the five intervals cut by four bounds: "< 10%", "10% to < 25%", … "≥ 75%".
export const intervals = (bounds: number[], unit: string) => [
  `< ${bounds[0]}${unit}`,
  ...bounds.slice(1).map((upper, i) => `${bounds[i]}${unit} to < ${upper}${unit}`),
  `≥ ${bounds.at(-1)}${unit}`,
]

export const pillarTexts: Record<Pillar, { question: string, method: string, why: string }> = {
  thematicExposure: {
    question: "What share of sales comes from electrification?",
    method: "Percentage of revenue",
    why: "The heaviest weight: the score first checks that a position fits the “age of electricity” thesis of the fund.",
  },
  digitalMaturity: {
    question: "Does the company really use digital tools and AI?",
    method: "Checklist of 5 questions",
    why: "Supports the thesis without defining it, so it weighs the same as innovation and financial strength.",
  },
  innovation: {
    question: "Does it invent products that sell?",
    method: "Checklist of 5 questions",
    why: "Shows whether the company can keep its place in the theme; the yes/no answers are too coarse for a heavier weight.",
  },
  financialStrength: {
    question: "Is it profitable with little debt?",
    method: "2 ratios",
    why: "A safeguard: it screens out fragile balance sheets, but it does not define the thesis and rests on only two ratios.",
  },
  resilience: {
    question: "Can it withstand a disruption?",
    method: "Checklist of 5 questions",
    why: "The second weight: the family office tolerates a maximum drawdown of 45%, so a dependence on one customer, region, supplier or commodity matters more than digital or innovation.",
  },
}

// Question codes of backend/scoring.py with the question and the condition for a "yes".
export const checklists: Partial<Record<Pillar, Record<string, [question: string, yesIf: string]>>> = {
  digitalMaturity: {
    dig_q1_ai_production: ["AI in production", "An actual use is described, not only a test or a budget"],
    dig_q2_measured_gain: ["Measured result", "A quantified gain is disclosed"],
    dig_q3_automated_ops: ["Automated operations", "Digital tools are deployed at scale"],
    dig_q4_sells_digital: ["Digital sales", "Software or digital services are sold to customers"],
    dig_q5_in_strategy: ["Strategy", "Digital is an official priority with targets"],
  },
  innovation: {
    inn_q1_rd_ge_4pct: ["R&D effort", `R&D ÷ revenue ≥ ${RD_THRESHOLD}%`],
    inn_q2_new_products: ["New products", "At least one launch in the last two financial years"],
    inn_q3_new_product_sales: ["Sales of new products", "A share or an amount of new product sales is disclosed"],
    inn_q4_patents_partners: ["Patents or partnerships", "At least one documented item"],
    inn_q5_invest_future: ["Investment in the future", "New capacity or technology, announced and funded"],
  },
  resilience: {
    res_q1_no_client_10pct: ["No dominant customer", "No customer at 10% of revenue or more"],
    res_q2_no_region_50pct: ["No dominant region", "Largest region under 50% of revenue"],
    res_q3_multi_suppliers: ["Diversified suppliers", "No key component depends on a single supplier without an alternative"],
    res_q4_backlog_1y: ["Strong order backlog", "Backlog ÷ annual revenue ≥ 1"],
    res_q5_commodity_hedge: ["Commodity protection", "Price hedging or indexation is described (copper…)"],
  },
}

// Score bands, lower bound included (the function profile() of dashboard/metrics.ts applies them).
export const profileBands: [from: number, to: number, name: Profile][] = [
  [85, 100, "Very favourable"], [70, 85, "Favourable"], [55, 70, "Intermediate"], [40, 55, "Fragile"], [20, 40, "Very fragile"],
]

export const limits = [
  "One set of financial thresholds for an industrial sector: regulated grid operators would need their own.",
  `One R&D threshold (${RD_THRESHOLD}%): a threshold per sector would be fairer, as a cable maker naturally invests less than an equipment maker.`,
  "Yes/no checklists gain in reproducibility what they lose in nuance.",
  "Part of the data is simulated (authorised by the professor) and always labelled as such.",
]
