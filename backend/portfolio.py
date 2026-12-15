"""Snapshot du vrai portefeuille IAM pour DigitalLens (mode « Portfolio »).

Sources, toutes lues sans jamais être modifiées :
- data/backtest/positions_2026-11.csv : les 179 positions du backtest au 30/11/2026 (poids en décimales) ;
- data/digitallens/portfolio/issuer-map.csv : table de correspondance relue, backtest_id → issuer_id ;
- data/research/universe.csv : nom, ISIN, secteur, pays et devise des entreprises de l'univers du kit ;
- data/digitallens/real/ (backend/importer.py) : observations et preuves réelles des 3 entreprises notées.

Sens unique : DigitalLens lit les positions du backtest, aucun score ne remonte vers le backtest.
"""
import csv
from decimal import Decimal

from . import backtest
from .contracts import DigitalLensSnapshot
from .digitallens import check, validate_type
from .importer import load_real
from .workshop import DATA_DIR, ROOT

POSITIONS = backtest.FILES["backtest/positions_2026-11.csv"]
PORTFOLIO_DATE = "2026-11-30"  # data/backtest/LISEZMOI.md : positions au 30/11/2026
MAP = ROOT / "data/digitallens/portfolio/issuer-map.csv"
UNIVERSE = DATA_DIR / "universe.csv"
POCKETS = {"Core": "core", "Satellite": "satellite", "Startup": "startup"}
MATCHES = {"exact", "manual"}
PENDING = "Awaiting the DigitalLens scoring engine (task C2)."


def read_csv(path):
    with path.open(encoding="utf-8-sig", newline="") as file:
        return list(csv.DictReader(file, strict=True))


def read_map(positions, universe, rated):
    """backtest_id → issuer_id, après contrôle de chaque ligne de la table."""
    names = {row["id"]: row["company"] for row in positions}
    mapping = {}
    for line, row in enumerate(read_csv(MAP), start=2):
        where = f"issuer-map.csv:{line}"
        source, target = row["backtest_id"], row["issuer_id"]
        check(source in names, f"{where} : {source} absent des positions du backtest")
        check(source not in mapping, f"{where} : {source} relié deux fois")
        check(row["backtest_name"] == names[source], f"{where} : nom du backtest différent pour {source}")
        check(target in universe or target in rated, f"{where} : {target} absent de universe.csv et de companies.csv")
        check(row["match"] in MATCHES and row["checked_by"].strip(), f"{where} : match ou checked_by invalide")
        mapping[source] = target
    return mapping


def company(issuer, row, universe, rated):
    """Fiche Company : données d'Émilie, sinon universe.csv, sinon le nom et le pays du backtest."""
    if issuer in rated:
        return rated[issuer]
    if issuer in universe:
        source = universe[issuer]
        return {"issuerId": issuer, "name": source["name"], "ticker": issuer, "isin": source["isin"] or None,
                "country": source["country"] or None, "sector": source["sector"] or None,
                "currency": source["currency"] or None, "description": None}
    return {"issuerId": issuer, "name": row["company"], "ticker": None, "isin": None,
            "country": row["country"] or None, "sector": None, "currency": None, "description": None}


def pending_scores(real, weights):
    """Une évaluation « pending » par entreprise notée : preuves collectées, score null en attente du moteur."""
    scores = []
    for item in real["companies"]:
        issuer = item["issuerId"]
        evidence = [e for e in real["evidence"] if e["issuerId"] == issuer]
        collected = max(e["collectedOn"] for e in evidence)
        scores.append({
            "evaluationId": f"{issuer}-pending",
            "issuerId": issuer,
            "evaluatedAt": f"{collected}T00:00:00Z",
            "pillars": {pillar: {
                "initialStars": None, "effectiveStars": None, "weightPct": weight, "contributionPoints": None,
                "justification": PENDING,
                "evidenceIds": [e["evidenceId"] for e in evidence if e["pillar"] == pillar],
                "status": "pending", "overrideId": None,
            } for pillar, weight in weights.items()},
            "globalScore": None,
            "coveragePct": None,
            "status": "pending",
        })
    return scores


def build_portfolio():
    """DigitalLensSnapshot réel : 179 positions, 3 entreprises notées en attente, scores null pour les autres."""
    from .digitallens import load_public  # import tardif : digitallens importe ce module

    positions = read_csv(POSITIONS)
    universe = {row["issuer_id"]: row for row in read_csv(UNIVERSE)}
    real = load_real()
    rated = {item["issuerId"]: item for item in real["companies"]}
    mapping = read_map(positions, universe, rated)

    companies, rows, keys = {}, [], set()
    for row in positions:
        issuer = mapping.get(row["id"], row["id"])
        check(row["pocket"] in POCKETS, f"positions : poche inconnue {row['pocket']} pour {row['id']}")
        weight = Decimal(row["weight"]) * 100
        check(weight > 0, f"positions : poids nul ou négatif pour {row['id']}")
        key = (issuer, PORTFOLIO_DATE, POCKETS[row["pocket"]])
        check(key not in keys, f"positions : {key} en double")  # règle 1 : entreprise, date et poche
        keys.add(key)
        companies.setdefault(issuer, company(issuer, row, universe, rated))
        rows.append({"issuerId": issuer, "pocket": POCKETS[row["pocket"]], "portfolioDate": PORTFOLIO_DATE,
                     "weightPct": float(weight), "momentumRank": None, "inPortfolio": True,
                     "eligible": None, "simulated": False})
    check(set(rated) <= set(companies), "Une entreprise notée n'est pas dans le portefeuille")

    # C2 : remplacer cette ligne par les scores du moteur de Clara (backend/scoring.py).
    scores = pending_scores(real, load_public("pillar-weights.json"))

    snapshot = {"simulated": False, "companies": list(companies.values()), "positions": rows,
                "indicators": real["indicators"], "evidence": real["evidence"],
                "scores": scores, "overrides": [], "scenarios": []}
    validate_portfolio(snapshot)
    return snapshot


def validate_portfolio(data):
    """Contrôles du snapshot réel, en plus des types du contrat."""
    validate_type(data, DigitalLensSnapshot, "Portefeuille")
    check(data["simulated"] is False and not any(p["simulated"] for p in data["positions"]),
          "Le portefeuille réel doit avoir simulated = false")
    issuers = {c["issuerId"] for c in data["companies"]}
    check(len(issuers) == len(data["companies"]), "Entreprise en double")
    keys = {(p["issuerId"], p["portfolioDate"], p["pocket"]) for p in data["positions"]}
    check(len(keys) == len(data["positions"]), "Position en double pour une même entreprise, date et poche")
    check(all(p["issuerId"] in issuers and p["pocket"] and p["weightPct"] and p["weightPct"] > 0
              for p in data["positions"]), "Position sans entreprise, sans poche ou sans poids")
    for score in data["scores"]:
        check(score["issuerId"] in issuers, f"Évaluation sans entreprise : {score['evaluationId']}")
        check((score["status"] == "evaluated") == (score["globalScore"] is not None),
              f"Score global incohérent : {score['evaluationId']}")
