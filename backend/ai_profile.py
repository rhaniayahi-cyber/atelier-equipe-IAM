"""Score IA, facteur IA et rendement attendu des entreprises du portefeuille (docs/ai-and-return.md).

- Score IA (0 à 100) = 50 × Adoption + 30 × Discours + 20 × R&D, chaque composante ramenée de 0 à 1 :
  Adoption = « oui » ÷ réponses aux 5 questions Digital (au moins 4 réponses) ;
  Discours = min(mentions IA pour 10 000 mots ÷ 10 ; 1) ; R&D = min(R&D ÷ CA ÷ 15 % ; 1).
  Une composante absente n'est jamais comptée 0 : elle est retirée et les poids restants sont ramenés à 100
  (score « partial »). Il faut au moins 2 composantes, dont l'Adoption ; sinon le score vaut null.
- Facteur IA : bêta sur un panier Big Tech, simulé (data/digitallens/simulated/ai-factor.csv).
- Rendement attendu (% par an) = €STR (agent Macro) + facteur IA × prime de risque IA (5 %, variantes 3 et 7 %).

Paramètres : config/ai-model.json. Les valeurs proviennent du snapshot du portefeuille (backend/portfolio.py),
lu seulement. Aucun résultat ne remonte vers le backtest ni vers les notes des piliers.
"""
import csv
import json
from decimal import Decimal

from .contracts import AiModel, AiSnapshot, evidence_origin
from .digitallens import check, validate_type
from .macro import load_macro
from .portfolio import SIMULATED
from .scoring import CHECKLISTS, PERCENT, number, usable_indicators
from .workshop import ROOT

MODEL = ROOT / "config/ai-model.json"
FACTORS = SIMULATED / "ai-factor.csv"
DENSITY_UNIT = ("count per 10,000 words",)


def load_model(path=MODEL):
    model = json.loads(path.read_text(encoding="utf-8"))
    validate_type(model, AiModel, "Modèle IA")
    weights = model["aiScoreWeights"]
    check(all(w > 0 for w in weights.values()) and sum(Decimal(str(w)) for w in weights.values()) == 100,
          "Modèle IA : les poids du score IA doivent être positifs et faire 100")
    check(model["aiPremiumPct"] in model["aiPremiumVariantsPct"], "Modèle IA : la prime centrale doit être une variante")
    return model


def capped(value, cap):
    return min(Decimal(str(value)) / Decimal(str(cap)), Decimal(1))


def ai_components(snapshot, issuer_id, model):
    """Composantes disponibles (valeur de 0 à 1, preuves, texte), absentes du résultat si non établies."""
    usable = usable_indicators(snapshot, issuer_id)
    parts = {}
    answers = [usable[("digitalMaturity", q)] for q in CHECKLISTS["digitalMaturity"] if ("digitalMaturity", q) in usable]
    if len(answers) >= model["minAdoptionAnswers"]:
        yes = sum(item["value"] == "yes" for item in answers)
        parts["adoption"] = (Decimal(yes) / len(answers), [r for item in answers for r in item["evidenceIds"]],
                             f"Adoption {yes}/{len(answers)} Digital answers yes")
    density = usable.get(("digitalMaturity", "ai_mentions_per_10k_words"))
    if density is not None:
        value = number(density, DENSITY_UNIT)
        check(value >= 0, f"{density['indicatorId']} : densité négative")
        parts["discourse"] = (capped(value, model["discourseCapPer10kWords"]), density["evidenceIds"],
                              f"AI vocabulary {value:g} per 10,000 words")
    research = usable.get(("innovation", "rd_to_revenue"))
    if research is not None:
        value = number(research, PERCENT)
        check(value >= 0, f"{research['indicatorId']} : R&D négative")
        parts["researchAndDevelopment"] = (capped(value, model["rdCapPct"]), research["evidenceIds"],
                                           f"R&D {value:g} % of revenue")
    return parts


def ai_score(snapshot, issuer_id, model, origins):
    """(score ou None, composantes utilisées, partiel, origine, preuves, justification)."""
    parts = ai_components(snapshot, issuer_id, model)
    weights = model["aiScoreWeights"]
    used = len(parts)
    evidence = list(dict.fromkeys(r for _, refs, _ in parts.values() for r in refs))
    text = "; ".join(label for _, _, label in parts.values()) or "No AI evidence"
    if "adoption" not in parts or used < model["minComponents"]:
        return None, used, used < len(weights), None, evidence, f"{text}. Insufficient evidence for an AI score."
    total = sum(Decimal(str(weights[k])) for k in parts)
    score = sum(Decimal(str(weights[k])) * value for k, (value, _, _) in parts.items()) / total * 100
    origin = "simulated" if any(origins[r] == "simulated" for r in evidence) else "real"
    partial = used < len(weights)
    if partial:
        text += f". Partial: {used} of {len(weights)} components, weights rescaled"
    return float(score), used, partial, origin, evidence, text + "."


def read_factors(path=FACTORS):
    with path.open(encoding="utf-8", newline="") as file:
        rows = list(csv.DictReader(file))
    factors = {}
    for row in rows:
        issuer = row["issuer_id"]
        check(issuer not in factors, f"ai-factor.csv : {issuer} en double")
        check(row["source_type"] == "simulated" and row["justification"].startswith("[simulated]"),
              f"ai-factor.csv : facteur simulé non signalé pour {issuer}")
        factors[issuer] = float(row["ai_factor"])
    return factors


def quadrant(score, factor, model):
    """Bornes incluses : score ≥ 50 et facteur ≥ 1,0 comptent du côté « haut »."""
    if score is None or factor is None:
        return None
    high_score, high_factor = score >= model["quadrantScore"], factor >= model["quadrantFactor"]
    if high_score:
        return "pricedIn" if high_factor else "opportunity"
    return "bubbleRisk" if high_factor else "outsideTheme"


def expected_return(risk_free, factor, premium):
    """€STR + facteur × prime, en % par an, calculé en Decimal ; null si une donnée manque (jamais 0)."""
    if risk_free is None or factor is None:
        return None
    return float(Decimal(str(risk_free)) + Decimal(str(factor)) * Decimal(str(premium)))


def build_ai(snapshot=None, macro=None, model=None, factors=None):
    if snapshot is None:
        from .portfolio import build_portfolio
        snapshot = build_portfolio()
    model = model or load_model()
    macro = macro if macro is not None else load_macro()
    factors = factors if factors is not None else read_factors()
    rate = next((r for r in macro["rates"] if r["seriesKey"] == model["riskFreeSeries"]), None)
    risk_free = rate["valuePct"] if rate else None
    origins = {e["evidenceId"]: evidence_origin(e) for e in snapshot["evidence"]}
    companies = [c["issuerId"] for c in snapshot["companies"]]
    check(set(factors) == set(companies), "ai-factor.csv : un facteur par entreprise du portefeuille attendu")

    profiles = []
    for issuer in companies:
        score, used, partial, origin, evidence, text = ai_score(snapshot, issuer, model, origins)
        factor = factors.get(issuer)
        scenarios = [{"premiumPct": p, "expectedReturnPct": expected_return(risk_free, factor, p)}
                     for p in model["aiPremiumVariantsPct"]]
        central = expected_return(risk_free, factor, model["aiPremiumPct"])
        profiles.append({
            "issuerId": issuer,
            "aiScore": score,
            "aiScoreComponents": used,
            "aiScorePartial": partial,
            "aiScoreOrigin": origin,
            "aiScoreEvidenceIds": evidence,
            "aiScoreJustification": text,
            "aiFactor": factor,
            "aiFactorOrigin": None if factor is None else "simulated",
            "expectedReturnPct": central,
            # Simulé dès qu'une composante l'est : ici, le facteur IA (version 1).
            "expectedReturnOrigin": None if central is None else "simulated",
            "returnScenarios": scenarios,
            "quadrant": quadrant(score, factor, model),
        })
    data = {"simulated": False, "model": model, "riskFree": rate, "profiles": profiles}
    validate_ai(data)
    return data


def validate_ai(data):
    validate_type(data, AiSnapshot, "Profils IA")
    ids = [p["issuerId"] for p in data["profiles"]]
    check(len(ids) == len(set(ids)), "Profils IA : entreprise en double")
    for p in data["profiles"]:
        where = f"Profil IA {p['issuerId']}"
        check(p["aiScore"] is None or 0 <= p["aiScore"] <= 100, f"{where} : score hors de 0 à 100")
        check((p["aiScore"] is None) == (p["aiScoreOrigin"] is None), f"{where} : origine du score")
        check((p["expectedReturnPct"] is None) == (p["expectedReturnOrigin"] is None), f"{where} : origine du rendement")
        check(p["expectedReturnPct"] is None or data["riskFree"] is not None, f"{where} : rendement sans taux sans risque")
        check(0 <= p["aiScoreComponents"] <= 3, f"{where} : nombre de composantes")
