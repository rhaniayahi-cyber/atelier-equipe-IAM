# DigitalLens — Real data

Three UTF-8 CSV tables in the format of the [data contract](../../../docs/data-contract.md), with snake_case columns: `issuer_id` maps to `issuerId`.

| File | Entity | Content |
| --- | --- | --- |
| [companies.csv](companies.csv) | Company | SU.PA, PRY.MI and PWR |
| [indicators.csv](indicators.csv) | Indicator | 90 observations for fiscal year 2025, including 45 checklist answers |
| [evidence.csv](evidence.csv) | Evidence | 71 evidence records: one per available observation, one for the not-applicable observation, plus one qualitative digitalMaturity record per issuer |

This data is real and sourced. Do not mix it with the [fictional demo](../demo/README.md): a mixed set would have to be flagged as simulated.

## Conventions

- Identifiers: `IND_SU_001`, `IND_PRY_001`, `IND_PWR_001`… for observations and `EV_SU_001`… for evidence. They are never reassigned.
- `evidence_ids` is a JSON array in the cell. Each evidence record refers to the same issuer, the same pillar and its observation (`indicator_id`).
- `period` is `2025` for the fiscal year ended 31 December 2025.
- Missing value: `value` empty, `availability` = `missing`, `evidence_ids` = `[]`. Never 0.
- Not applicable: `value` empty, `availability` = `notApplicable`, with an evidence record that explains why the metric does not apply.
- `value` is a number with a decimal point and no thousands separator. The exceptions have `unit` = `text`: `<10%` (an upper bound) and the checklist answers `yes` / `no`.
- Amounts stay in the document's currency, in millions (`EUR million`, `USD million`), with no currency conversion.
- `justification` starts with the value type, then gives the quote and the page, or the section for the 10-K:
  - `[reported]`: the value appears as such in the document.
  - `[proxy]`: a related measure, with the difference described.
  - `[calculated]`: computed from figures in the document, with the formula.
  - `[upperBound]`: the document only gives a ceiling.
- `page` is the page number printed in the document. The 10-K has no page numbers: `page` is empty and the justification gives the Item and section.
- A qualitative evidence record has an empty `indicator_id`: it documents the pillar without targeting an observation.

## digitalMaturity pillar

- `ai_mention_count` (unit `count`, `[calculated]`) counts, across the whole document:
  - “artificial intelligence”, case-insensitively;
  - “AI” in capitals as a whole word (`\bAI\b`), so “AI-enabled” counts but “GenAI” does not.

  The count is run on the extracted text, after rejoining words hyphenated across line breaks. “artificial intelligence (AI)” counts as 2. `page` is empty.
  - SU.PA: 28 + 205 = 233. One false positive excluded: “M AI N STAKEHOLDERS”, a letter-spaced chart heading.
  - PRY.MI: 23 + 48 = 71.
  - PWR: 2 + 1 = 3.
- `ai_mentions_per_10k_words` (unit `count per 10,000 words`, `[calculated]`) = `ai_mention_count` / words in the document × 10,000, rounded to two decimals.
  - Words are runs of letters or digits, optionally joined by an apostrophe or a hyphen, counted on the same normalised text. Table figures and letter-spaced headings count as words.
  - SU.PA: 233 / 365,561 words = 6.37.
  - PRY.MI: 71 / 242,659 = 2.93.
  - PWR: 3 / 82,039 = 0.37.
  - Each ratio has its own evidence record (`EV_SU_013`, `EV_PRY_011`, `EV_PWR_013`) that refers to the raw count.
- `digital_revenue_share` is filled in only when the document publishes the share or allows it to be calculated.
  - SU.PA: 8%, the “Software & Digital Services” share of the Digital Flywheel chart (p. 24). The attribution was checked using the position of the text on the page. Not used: the 19% for “Software & Services” (includes Field Services) and the 62% Digital Flywheel (includes connected products).
  - PRY.MI and PWR: missing.
- Qualitative evidence:
  - SU.PA: AI training for all employees (p. 91).
  - PRY.MI: priority AI use cases (p. 265).
  - PWR: AI as a driver of data center demand (Item 1). The 10-K does not describe any internal use of AI.

The counting script is kept outside the repository, in `data/local/tools/count_ai.py`.

## innovation pillar

- `rd_to_revenue` (% of revenue):
  - SU.PA: 5.9%, computed by the issuer (p. 23).
  - PRY.MI: missing. The report gives no R&D figure at group level that could be divided by group revenue. See the missing values table.
  - PWR: `notApplicable`. The 10-K has no R&D line: the Consolidated Statements of Operations go from cost of services to SG&A and amortization, and the filing contains no “research and development”, “R&D” or “research”, nor any XBRL ResearchAndDevelopment element. Evidence `EV_PWR_014` records this, with the `[reported]` prefix because it describes what the document reports.
- `patent_count` (unit `count`, `[reported]`), PRY.MI only: 757 granted patents at the end of 2025, from the entity-specific KPI table (p. 242). The same table gives 5,488 patents and patent applications; that figure is quoted in the evidence but not used as the value.
- `capex_to_revenue` (% of revenue, `[calculated]`), PWR only, as a replacement for `rd_to_revenue`: capital expenditures 609,154 / revenues 28,479,697 (USD thousand) × 100 = 2.1389, rounded to 2.14. Gross capital expenditures from the cash flow statement; proceeds from asset sales are not deducted. This measures investment intensity, not innovation spending, and is not comparable with the `rd_to_revenue` of SU.PA.

## Checklists (resilience, innovation, digitalMaturity)

One observation per question of the checklists in [methodology.md](../../../docs/methodology.md) (sections 4.3 to 4.6), with the indicator codes of the `indicators` sheet of `docs/scoring/DigitalLens donnees.xlsx` (`res_q1_no_client_10pct` … `dig_q5_in_strategy`).

- `value` = `yes` or `no`, `unit` = `text`, with its own evidence record. When an existing figure answers the question (top_customer_share, revenue_by_region, us_revenue_share, rd_to_revenue, patent_count, digital_revenue_share), the evidence quotes the same source and names that indicator.
- Without evidence, `value` is empty and `availability` = `missing`, never `no`. A `no` is given in two cases:
  - the document shows that the criterion is not met (SU.PA backlog below 1 year of revenue, PWR United States share of 93%);
  - the document contains the section where the information should appear, and it is not there. The justification then starts with `[reported]` and names the section examined (for example Item 7A for commodity hedging).
  When no section allows a conclusion, the value stays empty.
- Answers out of 5 (methodology: at least 4 are needed, otherwise the pillar is `missingEvidence`):

| Issuer | resilience | innovation | digitalMaturity |
| --- | --- | --- | --- |
| SU.PA | 5 (4 yes, 1 no) | 4 (4 yes) | 4 (4 yes) |
| PRY.MI | 3 (3 yes) | 4 (4 yes) | 4 (4 yes) |
| PWR | 4 (2 yes, 2 no) | 4 (4 yes) | 4 (4 no) |

- Calculated answers:
  - SU.PA `res_q2_no_region_50pct`: North America 15,438 / 40,152 = 38.4%.
  - SU.PA `res_q4_backlog_1y`: backlog 25,362 / revenue 40,152 = 0.63 year, so `no`.
  - PRY.MI `res_q2_no_region_50pct`: EMEA 9,376 / 19,650 = 47.7%, by location of the invoicing company.
  - PWR `res_q4_backlog_1y`: total backlog 43,976,408 / revenues 28,479,697 (USD thousand) = 1.54 years. Backlog is non-GAAP and includes estimated MSA orders; the remaining performance obligations alone (23,763,014) would give 0.83, so the answer depends on the measure.
- Answers that rest on a judgement:
  - SU.PA `res_q1_no_client_10pct`: the URD says the largest customer “does not exceed 10%”.
  - SU.PA `inn_q5_invest_future`: capitalized development costs and capex “to invest in its global supply chain and focus on innovation” (p. 23).
  - PRY.MI `res_q1_no_client_10pct` (`[proxy]`): IFRS 8.34 requires disclosure of any customer ≥ 10% of revenue, and the segment note (pp. 412–414) discloses none. The answer rests on the absence of a required disclosure, not on an explicit statement.
  - PRY.MI `dig_q3_automated_ops`: group ERP roll-out (p. 418) and smart factory/OEE models (p. 240).
  - PRY.MI `dig_q4_sells_digital`: PRY-CAM remote monitoring technology (p. 51), not a published digital revenue share.
  - PWR `inn_q4_patents_partners`: patented rights in intangible assets and the LUMA joint venture.
  - PWR `inn_q2_new_products`: new service offerings (turnkey mechanical, plumbing and process solutions; civil solutions) added through the 2024–2025 acquisitions, not developed in-house.
  - PWR `inn_q5_invest_future`: investment in transformer manufacturing and financed acquisitions (Dynamic Systems, about $1.26 billion in cash; $3,052 million paid for acquisitions in 2025).
  - PWR `inn_q3_new_product_sales` (`[proxy]`): revenues of the businesses acquired in 2025, $1,114,577 thousand (Note 6). These acquisitions brought the new offerings counted in `inn_q2_new_products`, but the amount also covers acquired businesses that sell existing services.
  - PWR `res_q5_commodity_hedge` = `no`: Item 7A names only interest rate and currency risk, and the filing contains no hedge. Some MSAs allow fuel price adjustments “within a certain range that may be insufficient” (Item 1A), and customers usually supply the materials (Item 1). Neither is presented as a protection.
  - PWR `dig_q2_measured_gain` = `no`: the MD&A explains the cost changes (Results of Operations) without any digital gain.
  - PWR `dig_q5_in_strategy` = `no`: the strategies in Item 1 include “developing our technological and training capabilities”, which is not described as digital and has no objective.

## Source register

| Issuer | Document | URL | Published | Collected | Publication rights |
| --- | --- | --- | --- | --- | --- |
| SU.PA | Schneider Electric – 2025 Universal Registration Document (English version) | https://www.se.com/ww/en/download/document/2025-URD/ | 2026-03-27, filed with the AMF | 2026-12-14 | Public document from the issuer. The repository publishes the link and short quotes, not the PDF (kept outside the repository in `data/local/`). Reproduction rights to be confirmed with the team. |
| PRY.MI | Prysmian – Integrated Annual Report 2025 | https://www.prysmian.com/sites/www.prysmian.com/files/media/documents/PRYSMIAN_2025%20-INTEGRATED%20ANNUAL%20REPORT_0.pdf | 2026-03-11, date of the auditors’ reports (the report states no publication date) | 2026-12-14 | Public document from the issuer. Same practice: link and short quotes, PDF kept in `data/local/`. Reproduction rights to be confirmed with the team. |
| PWR | Quanta Services – Form 10-K for the fiscal year ended December 31, 2025 | https://www.sec.gov/ix?doc=/Archives/edgar/data/1050915/000105091526000006/pwr-20251231.htm | 2026-02-19, EDGAR filing date | 2026-12-14 | Public filing with the SEC. Same practice: link and short quotes, HTML copy kept in `data/local/`. |

The SU.PA and PRY.MI company records take `name`, `isin`, `sector` and `country` from [universe.csv](../../research/universe.csv) (Financial Modeling Prep); `ticker` uses that source’s symbol. For PWR, the name, ticker and country come from the 10-K cover page (NYSE, headquartered in Houston). The 10-K gives no ISIN, so `isin` is empty. `sector` and `description` are empty for all three issuers, as no source was selected.

## Choices to be aware of

- SU.PA:
  - `thematic_revenue_share` (83%) is a proxy: the Energy Management segment share, which also includes buildings and residential.
  - The 30% for Data Center & Networks (p. 12) is a share of orders, not revenue, and is not used.
  - `rd_to_revenue` is computed by the issuer on a cash basis (p. 23).
  - `net_debt_to_ebitda` (1.64x) is calculated: net debt 13,721 (p. 23) / EBITDA 8,351 (EUR million). The URD publishes no EBITDA; it is operating income 6,699 (p. 494) + depreciation of property, plant and equipment 871 + amortization of intangible assets 781 (p. 496), impairment excluded. Net debt includes purchase commitments over non-controlling interests, as in the URD’s own net debt figure.
  - Regions are split by customer market.
- PRY.MI:
  - `thematic_revenue_share` (91.8%) is calculated from the segment revenues on p. 13: (Transmission 3,262 + Power Grid 3,811 + Electrification 10,959) / 19,650.
  - `operating_margin` is an adjusted EBITDA margin, not an EBITA margin.
  - `net_debt_to_ebitda` follows the credit agreement definition.
  - `free_cash_flow` is the levered cash flow from the cash flow table (773). The report also cites €1,171 million excluding non-ordinary items.
  - Regions are based on the registered office of the invoicing company, not the customer.
- PWR:
  - `thematic_revenue_share` (80.8%) is a proxy: the Electric segment share, which also includes communications and fiber work.
  - `operating_margin` is the GAAP operating margin, not adjusted.
  - `free_cash_flow` is calculated: operating cash flow 2,229,970 − capital expenditures 609,154 (USD thousand). Proceeds from asset sales are not deducted.
  - `net_debt_to_ebitda` is calculated: (763,898 + 5,231,008 − 439,508) / 2,560,056. Debt is at balance-sheet carrying amount and EBITDA is the unadjusted figure from the MD&A.
  - Regions are split by job location and converted from thousands to millions of USD. After rounding they add up to 28,479.8 against a total of 28,479.7.
  - `us_revenue_share` (93.0%) is reported as such in Note 4.

## Missing values

These observations have an empty `value` and `availability` = `missing`, because the document does not give them:

| Issuer | Indicator | Metric | Reason |
| --- | --- | --- | --- |
| SU.PA | IND_SU_002 | roic | Not in the URD. |
| PRY.MI | IND_PRY_002 | roic | Only the 2024 ROCE (16%) and a 2028 target (p. 12). |
| PRY.MI | IND_PRY_006 | rd_to_revenue | No group-level R&D figure. Not used, because each has a different scope: €35,955 thousand of R&D costs for the parent company Prysmian S.p.A. only (p. 519); €37.2 million of R&D within the EU taxonomy OpEx (p. 61); €59 million of capital expenditure for IT and R&D combined (p. 418). |
| PRY.MI | IND_PRY_007 | top_customer_share | Not mentioned, not even as an upper bound. |
| PRY.MI | IND_PRY_013 | digital_revenue_share | No software or digital share. The Digital Solutions segment sells telecom cables and equipment. |
| PWR | IND_PWR_005 | roic | Not in the 10-K. |
| PWR | IND_PWR_014 | digital_revenue_share | No share published. The “Technology, Manufacturing and Communications” customer category (13%) is a “directional” estimate, not digital revenue. |

Checklist questions without evidence (`missing`):

| Issuer | Metric | Reason |
| --- | --- | --- |
| SU.PA | inn_q3_new_product_sales | No share or amount of sales of new products. |
| SU.PA | dig_q2_measured_gain | No measured gain. AI is used to digitalize quality data for more than 90% of product turnover (p. 169), but that is coverage, not a gain. |
| PRY.MI | res_q3_multi_suppliers | The key supplier dependence section (p. 369) says Prysmian “relies on a large number of suppliers” but seeks alternatives to a single supplier only “where possible”, and its supplier segmentation includes a “sole supplier” criterion (p. 67). It neither names a single-source key component nor rules one out. |
| PRY.MI | res_q4_backlog_1y | Only the Transmission backlog is published (about €15.1 billion, p. 345; €17.3 billion with EGL4). That is 15.1 / 19.65 = 0.77 of group revenue (€19,650 million), but the other segments’ backlog is unknown, so the group ratio could be above or below 1. The financial statements give no remaining performance obligations under IFRS 15. |
| PRY.MI | inn_q1_rd_ge_4pct | No group-level R&D ratio (see rd_to_revenue). |
| PRY.MI | dig_q2_measured_gain | Only a target: reduce sales management time by 10-15% via AI (p. 266). |
| PWR | res_q3_multi_suppliers | The 10-K describes the risk “particularly in the event we rely on a single or small number of providers” (Item 1A) without saying whether it does. |
| PWR | inn_q1_rd_ge_4pct | Left empty on purpose. The scoring engine takes the answer from `rd_to_revenue` only, and leaves the question unanswered when that value is missing or not applicable (methodology section 4.5). For PWR, `rd_to_revenue` is `notApplicable`: the income statement has no R&D line. |
| PWR | dig_q3_automated_ops | Item 1A says “We rely on information technology systems to manage our operations and other business processes”, and Item 1 cites “fleet management software” among the safety monitoring tools, but neither describes the scale of deployment or any automation. Not enough to answer yes or no. |

`IND_PWR_006` (`rd_to_revenue`) is `notApplicable`, not missing: see the innovation pillar. The importer’s missing values report lists it separately, as “non applicable”.
