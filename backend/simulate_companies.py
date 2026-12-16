"""Données simulées DigitalLens pour les positions du portefeuille IAM sans collecte réelle.

Autorisé par l'enseignant : chaque valeur est marquée « simulated » (source_type, justification
et auteur) et n'est jamais présentée comme réelle. Les trois entreprises collectées par Émilie
(SU.PA, PRY.MI, PWR) sont exclues : leurs données réelles ne sont jamais remplacées.

Le jeu est déterministe : une même entreprise reçoit toujours les mêmes valeurs (graine tirée
de son identifiant). La marge et la dette nette / EBITDA viennent de data/research/universe.csv
quand l'entreprise y figure (valeurs réelles, source indiquée) ; sinon elles sont simulées.

Lancer depuis la racine : python3 -m backend.simulate_companies
Les CSV ont le même format que data/digitallens/real/ et passent le contrôle de backend/importer.py.
"""
import csv
import hashlib
import random
from pathlib import Path

from .workshop import ROOT

POSITIONS = ROOT / "data/backtest/positions_2026-11.csv"
MAP = ROOT / "data/digitallens/portfolio/issuer-map.csv"
UNIVERSE = ROOT / "data/research/universe.csv"
REAL = ROOT / "data/digitallens/real/companies.csv"
OUTPUT = ROOT / "data/digitallens/simulated"

COLLECTED = "2026-12-15"
PERIOD = "2025"
AUTHOR = "simulation"
SIM_DOC = "Simulated data for demonstration (authorised by the professor) - not a real company disclosure"
UNIVERSE_DOC = "data/research/universe.csv (Financial Modeling Prep)"

# Probabilité d'un « oui » par question, selon la poche (Core = tech, Satellite = réseaux et électrification).
YES = {
    "core": {"resilience": 0.6, "innovation": 0.75, "digitalMaturity": 0.75},
    "satellite": {"resilience": 0.65, "innovation": 0.55, "digitalMaturity": 0.5},
    "startup": {"resilience": 0.35, "innovation": 0.85, "digitalMaturity": 0.85},
}
EXPOSURE = {"core": (8, 45), "satellite": (45, 95), "startup": (30, 65)}
RD = {"core": (4, 16), "satellite": (1, 6), "startup": (15, 35)}
MARGIN = {"core": (6, 28), "satellite": (4, 22), "startup": (-15, 10)}
DEBT = {"core": (-1.0, 2.5), "satellite": (0.5, 4.5), "startup": (-2.0, 1.0)}
AI_PER_10K = {"core": (2.0, 12.0), "satellite": (0.2, 5.0), "startup": (6.0, 20.0)}

QUESTIONS = {
    "resilience": ["res_q1_no_client_10pct", "res_q2_no_region_50pct", "res_q3_multi_suppliers",
                   "res_q4_backlog_1y", "res_q5_commodity_hedge"],
    "innovation": ["inn_q2_new_products", "inn_q3_new_product_sales", "inn_q4_patents_partners",
                   "inn_q5_invest_future"],
    "digitalMaturity": ["dig_q1_ai_production", "dig_q2_measured_gain", "dig_q3_automated_ops",
                        "dig_q4_sells_digital", "dig_q5_in_strategy"],
}
COMPANY_COLUMNS = ["issuer_id", "name", "ticker", "isin", "country", "sector", "currency", "description"]
INDICATOR_COLUMNS = ["indicator_id", "issuer_id", "pillar", "metric", "value", "unit", "period",
                     "evidence_ids", "availability"]
EVIDENCE_COLUMNS = ["evidence_id", "issuer_id", "pillar", "indicator_id", "document_name", "source_type",
                    "url", "page", "published_on", "collected_on", "justification", "author"]


def read(path):
    with path.open(encoding="utf-8-sig", newline="") as file:
        return list(csv.DictReader(file))


def rng_for(issuer):
    seed = int(hashlib.sha256(issuer.encode("utf-8")).hexdigest()[:16], 16)
    return random.Random(seed)


def number(value, digits=2):
    text = f"{value:.{digits}f}"
    return text.rstrip("0").rstrip(".") if "." in text else text


def issuer_ids(positions, universe):
    """Identifiant stable de chaque ligne du backtest, à partir de l'ISIN (les id du backtest changent avec la poche).

    1. ISIN présent dans universe.csv : le ticker de l'univers (par exemple SU.PA) ;
    2. sinon, une exception relue dans issuer-map.csv (Quanta Services → PWR, ligne ST cotée aux États-Unis) ;
    3. sinon, l'ISIN lui-même.
    """
    by_isin = {row["isin"]: row["issuer_id"] for row in universe.values() if row.get("isin")}
    manual = {row["backtest_id"]: row["issuer_id"] for row in read(MAP)}
    ids = {}
    for row in positions:
        isin = row["isin"]
        ids[row["id"]] = by_isin.get(isin) or manual.get(row["id"]) or isin
    return ids


def companies_to_simulate():
    """Une entrée par entreprise (ST figure dans deux poches : on garde la poche la plus lourde)."""
    universe = {row["issuer_id"]: row for row in read(UNIVERSE)}
    positions = read(POSITIONS)
    ids = issuer_ids(positions, universe)
    real = {row["issuer_id"] for row in read(REAL)}
    chosen = {}
    for row in positions:
        issuer = ids[row["id"]]
        if issuer in real:
            continue
        weight = float(row["weight"])
        if issuer not in chosen or weight > chosen[issuer]["weight"]:
            chosen[issuer] = {"issuer": issuer, "isin": row["isin"], "name": row["company"],
                              "country": row["country"], "pocket": row["pocket"].lower(), "weight": weight,
                              "universe": universe.get(issuer)}
    return sorted(chosen.values(), key=lambda item: -item["weight"])


def build():
    companies, indicators, evidence = [], [], []
    for item in companies_to_simulate():
        issuer, pocket, rng = item["issuer"], item["pocket"], rng_for(item["issuer"])
        known = item["universe"]
        companies.append({
            "issuer_id": issuer,
            "name": known["name"] if known else item["name"],
            "ticker": issuer if known else "",
            "isin": known["isin"] if known else item["isin"],
            "country": known["country"] if known else item["country"],
            "sector": known["sector"] if known else "",
            "currency": known["currency"] if known else "",
            "description": "",
        })
        counter = 0

        def add(pillar, metric, value, unit, simulated=True, note=""):
            nonlocal counter
            counter += 1
            ind = f"SIM_{issuer}_{counter:03d}"
            ev = f"SIMEV_{issuer}_{counter:03d}"
            indicators.append({"indicator_id": ind, "issuer_id": issuer, "pillar": pillar, "metric": metric,
                               "value": value, "unit": unit, "period": PERIOD if simulated else "TTM",
                               "evidence_ids": f'["{ev}"]', "availability": "available"})
            evidence.append({
                "evidence_id": ev, "issuer_id": issuer, "pillar": pillar, "indicator_id": ind,
                "document_name": SIM_DOC if simulated else UNIVERSE_DOC,
                "source_type": "simulated" if simulated else "dataset",
                "url": "", "page": "", "published_on": "" if simulated else "2026-12-11",
                "collected_on": COLLECTED,
                "justification": f"[simulated] {note}" if simulated else f"[reported] {note}",
                "author": AUTHOR if simulated else "universe.csv",
            })

        low, high = EXPOSURE[pocket]
        add("thematicExposure", "thematic_revenue_share", number(rng.uniform(low, high), 1), "% of revenue",
            note=f"Share of revenue linked to electrification, drawn for a {pocket} holding.")

        margin = known and known.get("operatingMarginPercent")
        debt = known and known.get("netDebtToEbitda")
        if margin:
            add("financialStrength", "operating_margin", number(float(margin)), "% of revenue", simulated=False,
                note="Column operatingMarginPercent.")
        else:
            add("financialStrength", "operating_margin", number(rng.uniform(*MARGIN[pocket]), 1), "% of revenue",
                note="Operating margin drawn for demonstration.")
        if debt:
            add("financialStrength", "net_debt_to_ebitda", number(float(debt)), "x", simulated=False,
                note="Column netDebtToEbitda.")
        else:
            add("financialStrength", "net_debt_to_ebitda", number(rng.uniform(*DEBT[pocket]), 2), "x",
                note="Net debt / EBITDA drawn for demonstration.")

        # The answer follows the published (rounded) value, as the scoring engine reads it: 3.96 is published
        # as 4, so the answer is "yes" (threshold 4 % included, docs/methodology.md).
        rd = number(rng.uniform(*RD[pocket]), 1)
        add("innovation", "rd_to_revenue", rd, "% of revenue", note="R&D / revenue drawn for demonstration.")
        add("innovation", "inn_q1_rd_ge_4pct", "yes" if float(rd) >= 4 else "no", "text",
            note="Derived from the simulated R&D / revenue (threshold 4 %).")
        for pillar, metrics in QUESTIONS.items():
            chance = YES[pocket][pillar]
            for metric in metrics:
                add(pillar, metric, "yes" if rng.random() < chance else "no", "text",
                    note=f"Checklist answer drawn for a {pocket} holding.")

        per_10k = rng.uniform(*AI_PER_10K[pocket])
        add("digitalMaturity", "ai_mentions_per_10k_words", number(per_10k, 2), "count per 10,000 words",
            note="AI vocabulary density simulated for demonstration; not used in the pillar scores, "
                 "used in the AI score (docs/ai-and-return.md).")
    return companies, indicators, evidence


def write(path, columns, rows):
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="") as file:
        writer = csv.DictWriter(file, fieldnames=columns, lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def report(companies, indicators, evidence):
    """Rapport de l'agent IA en mode simulation, pour le journal des agents. Il ne change pas les CSV."""
    from .agents import now_utc

    return {"agentId": "ai", "name": "AI agent", "mode": "simulation", "ranAt": now_utc(), "status": "ok",
            "sources": ["data/backtest/positions_2026-11.csv (read only)", "data/research/universe.csv",
                        "Deterministic generator (backend/simulate_companies.py)"],
            "results": len(companies),
            "resultLabel": f"{len(companies)} simulated companies · {len(indicators):,} observations · "
                           f"{len(evidence):,} evidence records",
            "feeds": ["AI score", "DigitalLens pillars (scoring engine)"],
            "message": "Every value is marked simulated. The 3 real companies are collected by hand by an analyst "
                       "(data/digitallens/real) and are never replaced."}


def main(agents=None):
    from .agents import AGENTS, record_run

    companies, indicators, evidence = build()
    write(OUTPUT / "companies.csv", COMPANY_COLUMNS, companies)
    write(OUTPUT / "indicators.csv", INDICATOR_COLUMNS, indicators)
    write(OUTPUT / "evidence.csv", EVIDENCE_COLUMNS, evidence)
    record_run(report(companies, indicators, evidence), agents or AGENTS)
    print(f"{len(companies)} entreprises simulées, {len(indicators)} observations, {len(evidence)} preuves "
          f"dans {OUTPUT.relative_to(ROOT) if OUTPUT.is_relative_to(ROOT) else OUTPUT}")


if __name__ == "__main__":
    main()
