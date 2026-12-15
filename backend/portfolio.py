"""Snapshot du vrai portefeuille IAM pour DigitalLens (mode « Portfolio »).

Sources, toutes lues sans jamais être modifiées :
- data/backtest/positions_2026-11.csv : les 179 positions du backtest au 30/11/2026 (poids en décimales, ISIN) ;
- data/research/universe.csv : ticker, nom, ISIN, secteur, pays et devise des entreprises de l'univers du kit ;
- data/digitallens/portfolio/issuer-map.csv : les 2 exceptions relues dont l'ISIN n'est pas dans l'univers ;
- data/digitallens/real/ (backend/importer.py) : observations et preuves réelles des 3 entreprises notées ;
- data/digitallens/simulated/ : données simulées (autorisées par l'enseignant) pour les autres entreprises.
  Les données réelles sont prioritaires et ne sont jamais remplacées par une donnée simulée.

Identifiant d'une entreprise, à partir de l'ISIN de la ligne du backtest (les id du backtest changent avec
la poche et ne servent plus de clé) : 1. le ticker de universe.csv si l'ISIN y figure ; 2. sinon une exception
de issuer-map.csv ; 3. sinon l'ISIN lui-même.

Sens unique : DigitalLens lit les positions du backtest, aucun score ne remonte vers le backtest.
"""
import csv
import re
from decimal import Decimal

from . import backtest
from .contracts import DATASET_SOURCE, SIMULATED_SOURCE, DigitalLensSnapshot, evidence_origin
from .digitallens import check, validate_type
from .importer import load_real
from .workshop import DATA_DIR, ROOT

POSITIONS = backtest.FILES["backtest/positions_2026-11.csv"]
PORTFOLIO_DATE = "2026-11-30"  # data/backtest/LISEZMOI.md : positions au 30/11/2026
MAP = ROOT / "data/digitallens/portfolio/issuer-map.csv"
SIMULATED = ROOT / "data/digitallens/simulated"
# Seules origines admises pour une entreprise sans collecte réelle : la simulation, et les colonnes
# de universe.csv reprises telles quelles (marge, dette nette / EBITDA).
SIMULATED_SOURCES = {SIMULATED_SOURCE, DATASET_SOURCE}
# Marque attendue au début de la justification, selon l'origine (règle 9 du contrat).
TAGS = {"simulated": "[simulated]", "dataset": "[reported]"}
UNIVERSE = DATA_DIR / "universe.csv"
POCKETS = {"Core": "core", "Satellite": "satellite", "Startup": "startup"}
ISIN = re.compile(r"[A-Z]{2}[A-Z0-9]{9}[0-9]")
EXCEPTION = ("manual", "ISIN not in universe")
PENDING = "Awaiting the DigitalLens scoring engine (task C2)."


def read_csv(path):
    with path.open(encoding="utf-8-sig", newline="") as file:
        return list(csv.DictReader(file, strict=True))


def read_exceptions(positions, universe, rated):
    """ISIN → issuer_id pour les lignes dont l'ISIN n'est pas dans universe.csv, après contrôle de chaque ligne."""
    lines = {row["isin"]: row for row in positions}
    known = {row["isin"] for row in universe.values()}
    exceptions = {}
    for line, row in enumerate(read_csv(MAP), start=2):
        where = f"issuer-map.csv:{line}"
        isin, target = row["isin"], row["issuer_id"]
        check(isin in lines, f"{where} : ISIN {isin} absent des positions du backtest")
        check(isin not in exceptions, f"{where} : ISIN {isin} relié deux fois")
        check(isin not in known, f"{where} : ISIN {isin} présent dans universe.csv, l'exception est inutile")
        source = lines[isin]
        check((row["backtest_id"], row["backtest_name"]) == (source["id"], source["company"]),
              f"{where} : ligne du backtest différente pour {isin}")
        check(target in universe or target in rated, f"{where} : {target} absent de universe.csv et de companies.csv")
        check(row["issuer_name"] == (rated.get(target) or universe[target])["name"], f"{where} : nom différent pour {target}")
        check((row["match"], row["reason"]) == EXCEPTION and row["checked_by"].strip(),
              f"{where} : match, reason ou checked_by invalide")
        exceptions[isin] = target
    return exceptions


def issuer_ids(positions, universe, exceptions):
    """ISIN → identifiant DigitalLens : ticker de l'univers, sinon exception relue, sinon l'ISIN lui-même."""
    tickers = {row["isin"]: ticker for ticker, row in universe.items() if row["isin"]}
    ids = {}
    for row in positions:
        isin = row["isin"]
        check(bool(ISIN.fullmatch(isin)), f"positions : ISIN invalide pour {row['id']}")
        ids[isin] = tickers.get(isin) or exceptions.get(isin) or isin
    return ids


def company(issuer, row, universe, rated):
    """Fiche Company : données d'Émilie, sinon universe.csv, sinon le nom et le pays du backtest."""
    if issuer in rated:
        return rated[issuer]
    if issuer in universe:
        source = universe[issuer]
        return {"issuerId": issuer, "name": source["name"], "ticker": issuer, "isin": source["isin"] or None,
                "country": source["country"] or None, "sector": source["sector"] or None,
                "currency": source["currency"] or None, "description": None}
    return {"issuerId": issuer, "name": row["company"], "ticker": None, "isin": row["isin"],
            "country": row["country"] or None, "sector": None, "currency": None, "description": None}


def merge_simulated(real, simulated):
    """Ajoute les données simulées des entreprises sans collecte réelle. Le réel n'est jamais remplacé."""
    rated = {item["issuerId"] for item in real["companies"]}
    overlap = {item["issuerId"] for item in simulated["companies"]} & rated
    check(not overlap, f"Données simulées pour une entreprise réelle : {sorted(overlap)}")
    for item in simulated["evidence"]:
        check(item["sourceType"] in SIMULATED_SOURCES, f"Preuve simulée d'origine inattendue : {item['evidenceId']}")
        check(item["sourceType"] != SIMULATED_SOURCE or item["justification"].startswith(TAGS["simulated"]),
              f"Preuve simulée non signalée : {item['evidenceId']}")
    for key, field in (("indicators", "indicatorId"), ("evidence", "evidenceId")):
        ids = {item[field] for item in real[key]}
        clash = [item[field] for item in simulated[key] if item[field] in ids]
        check(not clash, f"Identifiant simulé déjà utilisé par une donnée réelle : {clash[:3]}")
    return {key: real[key] + simulated[key] for key in ("companies", "indicators", "evidence")}


def pending_scores(data, weights):
    """Une évaluation « pending » par entreprise documentée : preuves présentes, score null en attente du moteur."""
    scores = []
    for item in data["companies"]:
        issuer = item["issuerId"]
        evidence = [e for e in data["evidence"] if e["issuerId"] == issuer]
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
    documented = merge_simulated(real, load_real(SIMULATED))
    ids = issuer_ids(positions, universe, read_exceptions(positions, universe, rated))

    companies, rows, keys = {}, [], set()
    for row in positions:
        issuer = ids[row["isin"]]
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
    unknown = {item["issuerId"] for item in documented["companies"]} - set(companies)
    check(not unknown, f"Données pour une entreprise hors portefeuille : {sorted(unknown)[:3]}")

    # C2 : remplacer cette ligne par les scores du moteur de Clara (backend/scoring.py).
    scores = pending_scores(documented, load_public("pillar-weights.json"))

    # Jeu mixte (règle 9 du contrat) : simulated = false au niveau global, car les positions sont réelles ;
    # chaque preuve indique son origine par sourceType (document réel, « dataset » ou « simulated »).
    snapshot = {"simulated": False, "companies": list(companies.values()), "positions": rows,
                "indicators": documented["indicators"], "evidence": documented["evidence"],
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
    for item in data["evidence"]:
        # Chaque preuve indique son origine par sa marque ; « [simulated] » est réservée aux preuves simulées
        # (« [reported] » sert aussi aux valeurs publiées des documents réels).
        origin = evidence_origin(item)
        tag = TAGS.get(origin)
        check(bool(item["sourceType"].strip()) and (tag is None or item["justification"].startswith(tag))
              and (origin == "simulated") == item["justification"].startswith(TAGS["simulated"]),
              f"Origine de la preuve incohérente : {item['evidenceId']}")
    for score in data["scores"]:
        check(score["issuerId"] in issuers, f"Évaluation sans entreprise : {score['evaluationId']}")
        check((score["status"] == "evaluated") == (score["globalScore"] is not None),
              f"Score global incohérent : {score['evaluationId']}")
