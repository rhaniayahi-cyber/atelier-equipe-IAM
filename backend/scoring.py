"""Moteur de scoring DigitalLens. Applique docs/methodology.md aux données de backend/importer.py.

score_snapshot(load_real()) renvoie le même jeu complété par un CompanyScore par entreprise.
evaluate() calcule un score à partir d'étoiles déjà connues, par exemple après une révision.
"""
from datetime import datetime, timezone
from decimal import Decimal
from typing import get_args

from .contracts import CompanyScore, Evidence, Pillar
from .digitallens import check, load_public, validate_type, validate_weights
from .workshop import DATA_DIR, indexed, read_table

PILLARS = get_args(Pillar)
STATUS_PRIORITY = ("missingEvidence", "pending", "evaluated")

# Barèmes des sections 4.1 et 4.2 : chaque borne basse atteinte ajoute une étoile.
EXPOSURE_BOUNDS = (10, 25, 50, 75)  # % du CA
MARGIN_BOUNDS = (5, 8, 12, 16)  # % du CA
DEBT_BOUNDS = (1, 2, 3, 4)  # multiple d'EBITDA : chaque borne atteinte retire une étoile
RD_THRESHOLD = 4  # % du CA, question 1 Innovation
MIN_ANSWERS = 4

CHECKLISTS = {
    "resilience": ("res_q1_no_client_10pct", "res_q2_no_region_50pct", "res_q3_multi_suppliers",
                   "res_q4_backlog_1y", "res_q5_commodity_hedge"),
    "innovation": ("inn_q1_rd_ge_4pct", "inn_q2_new_products", "inn_q3_new_product_sales",
                   "inn_q4_patents_partners", "inn_q5_invest_future"),
    "digitalMaturity": ("dig_q1_ai_production", "dig_q2_measured_gain", "dig_q3_automated_ops",
                        "dig_q4_sells_digital", "dig_q5_in_strategy"),
}
# Preuves attendues : exposition, marge, dette, puis les 15 questions.
EXPECTED_PROOFS = 3 + sum(len(questions) for questions in CHECKLISTS.values())


def half_up(numerator, denominator):
    """Arrondi au demi supérieur en entiers : 9/2 donne 5, alors que round(4.5) donne 4."""
    return (2 * numerator + denominator) // (2 * denominator)


def exposure_stars(percent):
    return 1 + sum(percent >= bound for bound in EXPOSURE_BOUNDS)


def margin_stars(percent):
    return 1 + sum(percent >= bound for bound in MARGIN_BOUNDS)


def debt_stars(multiple, negative_ebitda=False):
    return 1 if negative_ebitda else 5 - sum(multiple >= bound for bound in DEBT_BOUNDS)


def finance_stars(margin, debt):
    return half_up(margin + debt, 2)


def checklist_stars(yes, answers):
    """None sous 4 réponses, sinon 5 × oui ÷ réponses, au moins 1 étoile."""
    return max(1, half_up(5 * yes, answers)) if answers >= MIN_ANSWERS else None


def rating(stars, justification, evidence_ids):
    return {"stars": stars, "justification": justification, "evidenceIds": list(dict.fromkeys(evidence_ids))}


def evaluate(issuer_id, ratings, weights=None, coverage=None, evaluated_at=None, evaluation_id=None):
    """CompanyScore à partir des cinq notes. Des étoiles à None suspendent le score.

    Une note accepte aussi status="pending", ou initialStars et overrideId après une révision.
    """
    weights = load_public("pillar-weights.json") if weights is None else weights
    validate_weights(weights)
    check(set(ratings) == set(PILLARS), f"{issuer_id} : les cinq piliers sont attendus")
    evaluated_at = evaluated_at or datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    pillars, points = {}, []
    for pillar in PILLARS:
        row = ratings[pillar]
        stars, initial = row["stars"], row.get("initialStars", row["stars"])
        for value in (stars, initial):
            check(value is None or (type(value) is int and 1 <= value <= 5),
                  f"{issuer_id}.{pillar} : étoiles attendues de 1 à 5, reçu {value!r}")
        status = row.get("status", "missingEvidence" if stars is None else "evaluated")
        check((status == "evaluated") == (stars is not None), f"{issuer_id}.{pillar} : statut {status} incohérent")
        # Decimal évite les écarts binaires ; aucun arrondi n'est appliqué.
        contribution = None if stars is None else Decimal(str(weights[pillar])) * stars / 5
        points.append(contribution)
        pillars[pillar] = {
            "initialStars": initial,
            "effectiveStars": stars,
            "weightPct": weights[pillar],
            "contributionPoints": None if contribution is None else float(contribution),
            "justification": row["justification"],
            "evidenceIds": row["evidenceIds"],
            "status": status,
            "overrideId": row.get("overrideId"),
        }

    states = {row["status"] for row in pillars.values()}
    score = {
        "evaluationId": evaluation_id or f"EVAL_{issuer_id}_{evaluated_at}",
        "issuerId": issuer_id,
        "evaluatedAt": evaluated_at,
        "pillars": pillars,
        "globalScore": None if None in points else float(sum(points)),
        "coveragePct": coverage,
        "status": next((s for s in STATUS_PRIORITY if s in states), None),
    }
    validate_type(score, CompanyScore, f"Score {issuer_id}")
    return score


def number(item, units):
    value = item["value"]
    check(type(value) in (int, float), f"{item['indicatorId']} : nombre attendu, reçu {value!r}")
    check(item["unit"] in units, f"{item['indicatorId']} : unité « {item['unit']} » inattendue")
    return value


PERCENT = ("%", "% of revenue")
MULTIPLE = ("x", "×")


def usable_indicators(snapshot, issuer_id):
    """Observations disponibles et prouvées, par pilier et par mesure.

    missing, notApplicable et les valeurs sans preuve sont absentes du résultat : jamais « no », jamais 0.
    """
    known = {proof["evidenceId"] for proof in snapshot["evidence"]}
    seen, usable = set(), {}
    for item in snapshot["indicators"]:
        if item["issuerId"] != issuer_id:
            continue
        key = (item["pillar"], item["metric"])
        check(key not in seen, f"{issuer_id} : {item['metric']} présent plusieurs fois, choisir une période")
        seen.add(key)
        if item["availability"] == "available" and known.intersection(item["evidenceIds"]):
            usable[key] = item
    return usable


def rate_exposure(usable):
    item = usable.get(("thematicExposure", "thematic_revenue_share"))
    if item is None:
        return rating(None, "Part du CA liée au thème non disponible ou sans preuve.", []), 0
    share = number(item, PERCENT)
    check(0 <= share <= 100, f"{item['indicatorId']} : part du CA hors de 0 à 100 %")
    return rating(exposure_stars(share), f"Part du CA liée au thème : {share:g} % ({item['period']}).",
                  item["evidenceIds"]), 1


def universe_evidence(issuer_id, row):
    """Preuve du pilier Finance pour les entreprises de universe.csv, absente de evidence.csv."""
    return {
        "evidenceId": f"EV_UNIVERSE_{issuer_id}",
        "issuerId": issuer_id,
        "pillar": "financialStrength",
        "indicatorId": None,
        "documentName": "data/research/universe.csv (Financial Modeling Prep)",
        "sourceType": "marketData",
        "url": None,
        "page": None,
        "publishedOn": None,
        "collectedOn": row["closeDate"],  # date des données du cliché
        "justification": f"operatingMarginPercent = {row['operatingMarginPercent'] or 'vide'} (%), "
                         f"netDebtToEbitda = {row['netDebtToEbitda'] or 'vide'} (×).",
        "author": "backend/scoring.py",
    }


def rate_finance(usable, universe_row, proof, simulated=frozenset()):
    """universe.csv si l'entreprise y figure, sinon ses propres indicateurs. Les deux sources ne sont pas mélangées.

    simulated : preuves de l'entreprise dont sourceType vaut « simulated ». Elles ne sont jamais citées comme rapport annuel.
    """
    if universe_row is not None:
        source, evidence_ids = "universe.csv", [proof["evidenceId"]]
        margin, debt, enterprise = (
            float(universe_row[key]) if universe_row[key].strip() else None
            for key in ("operatingMarginPercent", "netDebtToEbitda", "evToEbitda"))
        # L'EBITDA n'est pas publié : une VE / EBITDA négative révèle un EBITDA négatif.
        negative_ebitda = enterprise is not None and enterprise < 0
    else:
        rows = [usable.get(("financialStrength", key)) for key in ("operating_margin", "net_debt_to_ebitda")]
        margin = number(rows[0], PERCENT) if rows[0] else None
        debt = number(rows[1], MULTIPLE) if rows[1] else None
        evidence_ids = [ref for row in rows if row for ref in row["evidenceIds"]]
        # Sans aucun chiffre, l'origine est celle des autres preuves de l'entreprise.
        is_simulated = simulated.intersection(evidence_ids) if evidence_ids else simulated
        source = "données simulées" if is_simulated else "rapport annuel"
        negative_ebitda = False  # signe non fourni par les données : un ratio négatif est lu comme trésorerie nette

    found = (margin is not None) + (debt is not None)
    if found < 2:
        missing = [name for name, value in (("marge opérationnelle", margin), ("dette nette / EBITDA", debt))
                   if value is None]
        return rating(None, f"Donnée absente ({source}) : {', '.join(missing)}.", evidence_ids if found else []), found
    stars = margin_stars(margin), debt_stars(debt, negative_ebitda)
    return rating(finance_stars(*stars),
                  f"Marge opérationnelle {margin:g} % ({stars[0]} ★), dette nette / EBITDA {debt:g} × "
                  f"({stars[1]} ★). Source : {source}.", evidence_ids), found


def rate_checklist(usable, pillar):
    answers, evidence_ids, unanswered = [], [], []
    for question in CHECKLISTS[pillar]:
        item = usable.get((pillar, question))
        if item is not None:
            check(item["value"] in ("yes", "no"), f"{item['indicatorId']} : yes ou no attendu, reçu {item['value']!r}")
        if question == "inn_q1_rd_ge_4pct":
            # La réponse vient de rd_to_revenue ; capex_to_revenue n'est pas un substitut.
            research = usable.get((pillar, "rd_to_revenue"))
            if research is None:
                unanswered.append(question)
                continue
            answer = "yes" if number(research, PERCENT) >= RD_THRESHOLD else "no"
            check(item is None or item["value"] == answer,
                  f"{research['indicatorId']} : R&D ÷ CA contredit la réponse {question}")
            evidence_ids += research["evidenceIds"]
        elif item is None:
            unanswered.append(question)
            continue
        else:
            answer = item["value"]
        answers.append(answer)
        evidence_ids += item["evidenceIds"] if item else []
    yes = answers.count("yes")
    text = f"{len(answers)} réponses sur {len(CHECKLISTS[pillar])} : {yes} oui, {len(answers) - yes} non."
    if unanswered:
        text += f" Sans réponse : {', '.join(unanswered)}."
    if len(answers) < MIN_ANSWERS:
        text += f" Au moins {MIN_ANSWERS} réponses sont nécessaires."
    return rating(checklist_stars(yes, len(answers)), text, evidence_ids), len(answers)


def score_snapshot(snapshot, evaluated_at=None, universe=None, weights=None):
    """Copie du jeu avec un CompanyScore par entreprise et les preuves tirées de universe.csv."""
    if universe is None:
        columns = ("issuer_id", "closeDate", "operatingMarginPercent", "netDebtToEbitda", "evToEbitda")
        universe = indexed(read_table(DATA_DIR / "universe.csv", columns), "issuer_id", "universe.csv")
    scores, proofs = [], []
    for company in snapshot["companies"]:
        issuer_id = company["issuerId"]
        usable = usable_indicators(snapshot, issuer_id)
        row = universe.get(issuer_id)
        proof = None
        if row is not None:
            proof = universe_evidence(issuer_id, row)
            validate_type(proof, Evidence, proof["evidenceId"])
            proofs.append(proof)
        simulated = {item["evidenceId"] for item in snapshot["evidence"]
                     if item["issuerId"] == issuer_id and item["sourceType"] == "simulated"}
        rated = {"thematicExposure": rate_exposure(usable),
                 "financialStrength": rate_finance(usable, row, proof, simulated)}
        rated.update({pillar: rate_checklist(usable, pillar) for pillar in CHECKLISTS})
        # Convention proposée (section 5, à confirmer) : preuves disponibles ÷ preuves attendues.
        coverage = round(100 * sum(found for _, found in rated.values()) / EXPECTED_PROOFS, 2)
        scores.append(evaluate(issuer_id, {pillar: note for pillar, (note, _) in rated.items()},
                               weights, coverage, evaluated_at))
    return {**snapshot, "evidence": snapshot["evidence"] + proofs, "scores": snapshot["scores"] + scores}
