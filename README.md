# DigitalLens by IAM Fund

**DigitalLens checks and explains how exposed each of the 178 companies in the IAM fund is to electrification, and every rating rests on a piece of evidence.**

It observes the portfolio; it never chooses it. Scores do not feed back into the fund's backtest.

**Live site:** https://rhaniayahi-cyber.github.io/atelier-equipe-IAM/

> Tip: switch to **Demo** (top right). The Demo mode shows the three companies analysed from their annual reports (Schneider Electric, Prysmian, Quanta Services), with real evidence on every rating. The **Portfolio** mode shows all 178 companies, most of them with simulated data.

## Getting started

Requirements: Node.js 24 with npm, and Python 3.9 or later (`python3`). The backend only uses the Python standard library.

```sh
npm ci          # install the exact dependencies
npm run dev     # local site; Vite also starts the Python API (port 4178)
npm test        # all tests (Python, plus the Node tests they launch)
npm run build   # type check, front-end build, and export of the API to dist/api/
```

Open the address printed by Vite (usually http://localhost:5173). Do not start the API separately: `npm run dev` does it. The published site is static: during the build, the backend writes the same JSON files as the local API to `dist/api/`.

## The agents

Each agent is a small Python program without dependencies, run by hand. It saves its results in a dated, sourced file and writes a report to the agents' log (`data/digitallens/agents/`). The site only reads these files: neither `npm test` nor `npm run build` calls the Internet. Details: [docs/agents.md](docs/agents.md).

| Agent | Command | Mode | Sources | Feeds |
|---|---|---|---|---|
| Macro agent | `python3 -m backend.macro --update` | Live | ECB Data Portal: €STR and deposit facility rate | Expected return, rate banner |
| News agent | `python3 -m backend.news --update` | Live | Google News public RSS feed, `universe.csv` | Latest news (Dashboard, company sheet) |
| AI agent | `python3 -m backend.simulate_companies` | Simulation (175 companies) | Deterministic generator, backtest positions (read only), `universe.csv` | AI score, pillars |

Without Internet, the live agents keep the previous file, say so and exit with code 1; the log records the failure. The **AI Agents** page shows the log.

## The method in brief

Every company gets 1 to 5 stars on five pillars ([docs/methodology.md](docs/methodology.md)); the weights live in [config/pillar-weights.json](config/pillar-weights.json).

| Pillar | Question | Weight |
|---|---|---|
| Thematic exposure | What share of sales comes from electricity? | 35 |
| Resilience | Does the company withstand a disruption? | 20 |
| Financial strength | Is it profitable and lightly indebted? | 15 |
| Innovation | Does it invent products that sell? | 15 |
| Digital maturity and AI | Does it really use digital tools and AI? | 15 |

- **Score out of 100** = sum of weight × stars ÷ 5, with no rounding. Profiles: Very favourable (85+), Favourable (70+), Intermediate (55+), Fragile (40+), Very fragile.
- **No evidence, no score.** If a mandatory proof is missing, or a checklist has fewer than 4 answers, the rating is **suspended** (`missingEvidence`): the score is `null`, never 0.
- **AI score (0 to 100)** = 50 × adoption + 30 × discourse + 20 × R&D. A missing component is dropped and the score is shown as "partial".
- **Expected return** = €STR + AI factor × AI risk premium (5 % a year, variants 3 % and 7 %). The AI factor is simulated in version 1.

The AI score and the expected return never change the pillar ratings, the overall score or the backtest. Details: [docs/ai-and-return.md](docs/ai-and-return.md).

## The data

| Data | Companies | Origin |
|---|---|---|
| Real ratings | 3 (Schneider Electric, Prysmian, Quanta Services) | Annual reports, with document, page, dates and quote for every proof ([source register](data/digitallens/real/README.md)) |
| Real financial figures | 18 of the simulated companies | `data/research/universe.csv` (Financial Modeling Prep) |
| Simulated ratings | 175, marked "simulated" everywhere | [data/digitallens/simulated/](data/digitallens/simulated/README.md) |
| Positions and fund weights | 179 positions, 178 companies | Backtest at 30 Nov 2026 ([data/backtest/](data/backtest/LISEZMOI.md)), **read, never modified** |

The data contract is described in [docs/data-contract.md](docs/data-contract.md), and how to read it in [docs/data-access.md](docs/data-access.md).

## The pages

| Page | Address | What it shows |
|---|---|---|
| Dashboard | `#dashboard` | Key figures, positions, AI score vs AI factor, pockets vs targets, alerts, latest news, AI agents briefing |
| Companies | `#companies` | Search and filters on the companies assessed |
| Company sheet | `#company/ID` | Score, pillars, evidence and AI for one company |
| Compare | `#compare` | Two companies side by side: radar of the five pillars and table of the gaps in stars and points |
| Methodology | `#methodology` | Pillars, scales, control cases and the weight sensitivity simulator |
| Backtest | `#backtest` | The fund's strategy and backtest results, read only |
| AI Agents | `#agents` | What each agent does, its sources and its last run |
| Investment | `#investment` | Workshop kit page: portfolio vs benchmark |
| Research | `#research` | Workshop kit page: research universe and issuer sheets |

## Repository layout

| Folder | Contents |
|---|---|
| `frontend/` | The site (TypeScript, Vite): one folder per domain (`dashboard/`, `research/`, `analysis/`, `methodology/`, `backtest/`, `agents/`) and shared code in `shared/` |
| `backend/` | Python API and export, data import and checks, scoring engine, agents |
| `data/` | Real and simulated DigitalLens data, agent results, backtest (read only), workshop research data |
| `docs/` | Methodology, AI score and return, agents, data contract, team workflow |
| `config/` | Pillar weights and AI model parameters |
| `test/` | Python tests and the Node tests they launch |

## The team

| Member | Role |
|---|---|
| Rhania Yahi (Tech Lead) | Architecture, data contract, API, Dashboard, Demo mode, Macro, News and AI agents, AI score and expected return, visual identity, integration |
| Clara Hammadi | Methodology, scoring engine, company sheet, Methodology page and sensitivity simulator, Compare page |
| Émilie Gabriel | Real data collection (Schneider, Prysmian, Quanta), evidence and checklists, import and validation, Companies page |
| Lena Meira | Fund strategy and backtest, export of the results, Backtest page |

How we worked: [docs/team-workflow.md](docs/team-workflow.md).

## Limits

- Single financial thresholds for an industrial sector; regulated grid operators would need their own.
- Single R&D threshold (4 %): one threshold per sector would be fairer (a cable maker naturally invests less than an equipment maker).
- Binary checklists: they gain in reproducibility what they lose in nuance.
- Part of the data is synthetic (allowed by the teacher) and marked as such.
- AI factor simulated: the AI score vs AI factor table and the expected return illustrate the method.
- The AI score is partly declarative (vocabulary); its caps and weights were set by judgement and should be reviewed with real data.
- One-factor return model: it ignores the other sources of return (market, electrification theme, size).

## Credits

DigitalLens started from the workshop kit of Centrale Marseille (market data, a Python API and an example dashboard, kept as the Investment and Research pages).
