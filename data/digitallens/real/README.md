# DigitalLens — Real data

Three UTF-8 CSV tables in the format of the [data contract](../../../docs/data-contract.md), with snake_case columns: `issuer_id` maps to `issuerId`.

| File | Entity | Content |
| --- | --- | --- |
| [companies.csv](companies.csv) | Company | SU.PA, PRY.MI and PWR |
| [indicators.csv](indicators.csv) | Indicator | 45 observations for fiscal year 2025 |
| [evidence.csv](evidence.csv) | Evidence | 40 evidence records: one per available observation, one for the not-applicable observation, plus one qualitative digitalMaturity record per issuer |

This data is real and sourced. Do not mix it with the [fictional demo](../demo/README.md): a mixed set would have to be flagged as simulated.

## Conventions

- Identifiers: `IND_SU_001`, `IND_PRY_001`, `IND_PWR_001`… for observations and `EV_SU_001`… for evidence. They are never reassigned.
- `evidence_ids` is a JSON array in the cell. Each evidence record refers to the same issuer, the same pillar and its observation (`indicator_id`).
- `period` is `2025` for the fiscal year ended 31 December 2025.
- Missing value: `value` empty, `availability` = `missing`, `evidence_ids` = `[]`. Never 0.
- Not applicable: `value` empty, `availability` = `notApplicable`, with an evidence record that explains why the metric does not apply.
- `value` is a number with a decimal point and no thousands separator. The only exception is `<10%` (an upper bound), with `unit` = `text`.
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
| SU.PA | IND_SU_004 | net_debt_to_ebitda | Neither the ratio nor EBITDA is in the URD. Net debt alone (€13,721 million, p. 23) is not enough. |
| PRY.MI | IND_PRY_002 | roic | Only the 2024 ROCE (16%) and a 2028 target (p. 12). |
| PRY.MI | IND_PRY_006 | rd_to_revenue | No group-level R&D figure. Not used, because each has a different scope: €35,955 thousand of R&D costs for the parent company Prysmian S.p.A. only (p. 519); €37.2 million of R&D within the EU taxonomy OpEx (p. 61); €59 million of capital expenditure for IT and R&D combined (p. 418). |
| PRY.MI | IND_PRY_007 | top_customer_share | Not mentioned, not even as an upper bound. |
| PRY.MI | IND_PRY_013 | digital_revenue_share | No software or digital share. The Digital Solutions segment sells telecom cables and equipment. |
| PWR | IND_PWR_005 | roic | Not in the 10-K. |
| PWR | IND_PWR_014 | digital_revenue_share | No share published. The “Technology, Manufacturing and Communications” customer category (13%) is a “directional” estimate, not digital revenue. |

`IND_PWR_006` (`rd_to_revenue`) is `notApplicable`, not missing: see the innovation pillar. The importer’s missing values report counts it together with the missing values.
