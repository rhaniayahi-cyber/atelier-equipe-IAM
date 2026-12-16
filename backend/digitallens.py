"""Ressources publiques de démonstration. Aucune découverte de fichiers."""
import json
import math
from decimal import Decimal
from typing import Literal, Union, get_args, get_origin

from .contracts import DigitalLensSnapshot, PillarWeights
from .workshop import ROOT, OUTPUT, export_snapshot

DEMO = ROOT / "data/digitallens/demo"
FILES = {
    "digitallens.json": DEMO / "snapshot.json",
    "digitallens-override.json": DEMO / "override.json",
    "pillar-weights.json": ROOT / "config/pillar-weights.json",
    # Vrai portefeuille IAM, construit par backend/portfolio.py à partir de cette table
    # et des positions du backtest (lues seulement).
    "digitallens-portfolio.json": ROOT / "data/digitallens/portfolio/issuer-map.csv",
    # Agent Macro : taux de la BCE enregistrés par backend/macro.py (jamais téléchargés ici).
    "digitallens-macro.json": ROOT / "data/digitallens/macro/ecb-rates.json",
    # Score IA, facteur IA et rendement attendu, calculés par backend/ai_profile.py avec ce modèle.
    "digitallens-ai.json": ROOT / "config/ai-model.json",
    # Agent News : actualités enregistrées par backend/news.py (jamais téléchargées ici).
    "digitallens-news.json": ROOT / "data/digitallens/news/news.json",
    # Journal des agents : dernier rapport de chaque agent (backend/agents.py).
    "digitallens-agents.json": ROOT / "data/digitallens/agents",
}


def check(condition, message):
    if not condition:
        raise ValueError(message)


def validate_type(value, kind, path):
    """Réutilise les TypedDict du contrat pour refuser les champs manquants ou inattendus."""
    origin, args = get_origin(kind), get_args(kind)
    if origin is Union:
        for option in args:
            try:
                validate_type(value, option, path)
                return
            except ValueError:
                continue
        raise ValueError(f"{path} : valeur incompatible avec {kind}")
    if origin is Literal:
        check(any(type(value) is type(x) and value == x for x in args), f"{path} : attendu {args}")
    elif origin is list:
        check(isinstance(value, list), f"{path} : liste attendue")
        for i, item in enumerate(value):
            validate_type(item, args[0], f"{path}[{i}]")
    elif hasattr(kind, "__required_keys__"):
        fields = kind.__annotations__
        check(isinstance(value, dict), f"{path} : objet attendu")
        check(value.keys() == fields.keys(), f"{path} : champs incorrects {value.keys() ^ fields.keys()}")
        for key, field in fields.items():
            validate_type(value[key], field, f"{path}.{key}")
    elif kind is float:
        check(type(value) in (int, float) and math.isfinite(value), f"{path} : nombre attendu")
    else:
        check(type(value) is kind, f"{path} : type {kind.__name__} attendu")


def validate_weights(weights):
    validate_type(weights, PillarWeights, "pondérations")
    check(all(0 <= n <= 100 for n in weights.values())
          and sum(Decimal(str(n)) for n in weights.values()) == 100,
          "Pondérations invalides, total attendu de 100 %")


def validate_demo(data, variant):
    validate_type(data, DigitalLensSnapshot, "DigitalLens")
    expected = {"DEMO_A"} if variant else {"DEMO_A", "DEMO_B", "DEMO_C", "DEMO_D"}
    check(data["simulated"] and all(p["simulated"] for p in data["positions"]),
          "Seules les simulations sont publiables")
    check(all(e["sourceType"] == "simulated" and e["url"] is None for e in data["evidence"]),
          "Source non simulée ou lien externe dans la démo")
    check(bool(data["overrides"]) == variant, "Variante de démonstration incorrecte")

    def index(rows, field):
        result = {row[field]: row for row in rows}
        check(len(result) == len(rows) and all(result), f"{field} vide ou en double")
        return result

    for collection in ("companies", "positions"):
        check(set(index(data[collection], "issuerId")) == expected, f"{collection} : échantillon incorrect")
    indicators = index(data["indicators"], "indicatorId")
    evidence = index(data["evidence"], "evidenceId")
    scores = index(data["scores"], "evaluationId")
    events = index(data["overrides"], "overrideId")
    index(data["scenarios"], "scenarioId")
    check({s["issuerId"] for s in scores.values()} == expected, "Évaluations incomplètes")

    def proof(ref, issuer, pillar):
        source = evidence.get(ref)
        check(source and (source["issuerId"], source["pillar"]) == (issuer, pillar),
              f"Preuve absente ou incompatible : {ref}")
        return source

    for key, item in indicators.items():
        check(item["issuerId"] in expected and (item["availability"] == "available")
              == (item["value"] is not None), f"Indicateur incohérent : {key}")
        for ref in item["evidenceIds"]:
            source = proof(ref, item["issuerId"], item["pillar"])
            check(source["indicatorId"] == key, f"Indicateur incompatible : {ref}")
    for ref, source in evidence.items():
        key = source["indicatorId"]
        check(source["issuerId"] in expected and (key is None or
              (key in indicators and ref in indicators[key]["evidenceIds"])), f"Preuve orpheline : {ref}")

    for key, score in scores.items():
        states = {row["status"] for row in score["pillars"].values()}
        status = next(s for s in ("missingEvidence", "pending", "evaluated") if s in states)
        total = score["globalScore"]
        check(score["status"] == status and ((status == "evaluated" and total is not None
              and 0 <= total <= 100) or (status != "evaluated" and total is None)),
              f"Score global incohérent : {key}")
        for pillar, row in score["pillars"].items():
            for ref in row["evidenceIds"]:
                proof(ref, score["issuerId"], pillar)
            rated = row["status"] == "evaluated"
            check((row["effectiveStars"] is not None) == rated
                  and (row["contributionPoints"] is not None) == rated
                  and (not rated or row["evidenceIds"]), f"Note incohérente : {key}.{pillar}")
            event = row["overrideId"]
            if event is None:
                check(row["initialStars"] == row["effectiveStars"], f"Révision absente : {key}")
            else:
                check(event in events and events[event]["pillar"] == pillar
                      and events[event]["issuerId"] == score["issuerId"], f"Révision inconnue : {event}")

    for ref, event in events.items():
        issuer, pillar = event["issuerId"], event["pillar"]
        proof(event["newEvidenceId"], issuer, pillar)
        old, new = (scores.get(event[k]) for k in ("previousEvaluationId", "newEvaluationId"))
        check(old and new and old["issuerId"] == new["issuerId"] == issuer
              and old["evaluatedAt"] < new["evaluatedAt"] and event["justification"].strip()
              and new["pillars"][pillar]["overrideId"] == ref
              and event["newEvidenceId"] in new["pillars"][pillar]["evidenceIds"],
              f"Historique incorrect : {ref}")
        for prefix, version in (("previous", old), ("new", new)):
            check(event[prefix + "Stars"] == version["pillars"][pillar]["effectiveStars"]
                  and event[prefix + "GlobalScore"] == version["globalScore"], f"Révision incohérente : {ref}")
    for scenario in data["scenarios"]:
        validate_weights(scenario["weightsPct"])
        for key, result in index(scenario["results"], "evaluationId").items():
            check(key in scores and all((result[k] is None) == (scores[key]["globalScore"] is None)
                  for k in ("simulatedScore", "deltaPoints")), f"Résultat simulé incohérent : {key}")


def load_public(name):
    try:
        if name == "digitallens-portfolio.json":
            from .portfolio import build_portfolio  # import tardif : portfolio importe ce module
            return build_portfolio()
        if name == "digitallens-macro.json":
            from .macro import load_macro  # import tardif, comme portfolio
            return load_macro(FILES[name])
        if name == "digitallens-news.json":
            from .news import load_news
            return load_news(FILES[name])
        if name == "digitallens-agents.json":
            from .agents import load_journal
            return load_journal(FILES[name])
        if name == "digitallens-ai.json":
            from .ai_profile import build_ai
            from .macro import load_macro
            return build_ai(macro=load_macro(FILES["digitallens-macro.json"]))
        data = json.loads(FILES[name].read_text(encoding="utf-8"))
        if name == "pillar-weights.json":
            validate_weights(data)
        else:
            validate_demo(data, name == "digitallens-override.json")
        return data
    except (OSError, ValueError, OverflowError) as exc:
        raise ValueError(f"DigitalLens : lecture de {name} impossible ({exc})") from exc


def export_demo(folder=OUTPUT.parent):
    resources = {name: load_public(name) for name in FILES}
    for name, data in resources.items():
        export_snapshot(data, folder / name)
