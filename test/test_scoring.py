import copy
import unittest

from backend.contracts import DigitalLensSnapshot
from backend.digitallens import load_public, validate_type
from backend.importer import load_real
from backend.scoring import (CHECKLISTS, PILLARS, checklist_stars, debt_stars, evaluate, exposure_stars,
                             finance_stars, margin_stars, rating, score_snapshot)

WHEN = "2026-12-15T12:00:00Z"


def ratings(*stars):
    """Ordre de la section 7 : exposition, digital, innovation, finance, résilience."""
    return {pillar: rating(n, "Cas de contrôle", []) for pillar, n in zip(PILLARS, stars)}


class ControlCaseTests(unittest.TestCase):
    """Cas de contrôle de docs/methodology.md, section 7."""

    def test_expected_scores(self):
        for label, stars, expected in (("A", (5, 3, 4, 4, 3), 80), ("B", (4, 4, 3, 5, 4), 80),
                                       ("C", (3, 5, 4, 3, 4), 73), ("D", (5, 3, 4, None, 3), None),
                                       ("A révisée", (5, 3, 4, 4, 4), 84),
                                       ("tout à 1", (1,) * 5, 20), ("tout à 5", (5,) * 5, 100)):
            with self.subTest(label):
                score = evaluate(label, ratings(*stars), evaluated_at=WHEN)
                self.assertEqual(score["globalScore"], expected)
                self.assertEqual(score["status"], "missingEvidence" if expected is None else "evaluated")

    def test_matches_demo_files(self):
        for name in ("digitallens.json", "digitallens-override.json"):
            for demo in load_public(name)["scores"]:
                with self.subTest(demo["evaluationId"]):
                    rows = {pillar: {"stars": row["effectiveStars"], **{
                        key: row[key] for key in ("initialStars", "overrideId", "justification", "evidenceIds")}}
                        for pillar, row in demo["pillars"].items()}
                    self.assertEqual(evaluate(demo["issuerId"], rows, coverage=demo["coveragePct"],
                                              evaluated_at=demo["evaluatedAt"],
                                              evaluation_id=demo["evaluationId"]), demo)

    def test_refused_inputs(self):
        weights = load_public("pillar-weights.json")
        with self.assertRaisesRegex(ValueError, "total attendu de 100"):
            evaluate("X", ratings(3, 3, 3, 3, 3), {**weights, "resilience": 21})
        for stars in (0, 6, -1, 3.5, True, "4"):
            with self.subTest(stars=stars), self.assertRaisesRegex(ValueError, "étoiles attendues de 1 à 5"):
                evaluate("X", ratings(stars, 3, 3, 3, 3))

    def test_no_rounding_of_contributions_or_score(self):
        weights = dict(zip(PILLARS, (35.5, 14.5, 15.25, 14.75, 20)))
        score = evaluate("X", ratings(4, 3, 3, 3, 3), weights, evaluated_at=WHEN)
        self.assertEqual(score["pillars"]["innovation"]["contributionPoints"], 9.15)
        self.assertEqual(score["globalScore"], 67.1)

    def test_status_priority(self):
        rows = ratings(5, 5, 5, 5, None)
        rows["resilience"]["status"] = "pending"
        score = evaluate("X", rows)
        self.assertEqual((score["status"], score["globalScore"]), ("pending", None))
        rows["innovation"]["stars"] = None
        self.assertEqual(evaluate("X", rows)["status"], "missingEvidence")


class ScaleTests(unittest.TestCase):
    def test_half_is_rounded_up(self):
        self.assertEqual(round(4.5), 4)  # le piège évité par le moteur
        self.assertEqual(finance_stars(5, 4), 5)
        self.assertEqual(finance_stars(2, 3), 3)
        self.assertEqual(checklist_stars(2, 4), 3)  # 2,5

    def test_lower_bounds_are_included(self):
        for scale, cases in (
                (exposure_stars, ((0, 1), (9.99, 1), (10, 2), (25, 3), (50, 4), (74.99, 4), (75, 5))),
                (margin_stars, ((-3, 1), (4.99, 1), (5, 2), (8, 3), (12, 4), (15.99, 4), (16, 5))),
                (debt_stars, ((-1.16, 5), (0.99, 5), (1, 4), (2, 3), (3, 2), (3.99, 2), (4, 1)))):
            for value, stars in cases:
                with self.subTest(scale=scale.__name__, value=value):
                    self.assertEqual(scale(value), stars)
        self.assertEqual(debt_stars(-2, negative_ebitda=True), 1)

    def test_checklist_minimum(self):
        self.assertIsNone(checklist_stars(3, 3))
        self.assertEqual(checklist_stars(0, 5), 1)
        self.assertEqual(checklist_stars(4, 4), 5)


class RealDataTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.real = load_real()

    def scores(self, data=None, **options):
        result = score_snapshot(data or self.real, evaluated_at=WHEN, **options)
        return {score["issuerId"]: score for score in result["scores"]}

    def edited(self, issuer, metric, **changes):
        data = copy.deepcopy(self.real)
        next(i for i in data["indicators"] if (i["issuerId"], i["metric"]) == (issuer, metric)).update(changes)
        return data

    def test_three_companies_against_the_workbook(self):
        """Compare aux étoiles de docs/scoring/DigitalLens donnees.xlsx, onglet scores_reference."""
        expected = {
            "SU.PA": ((5, 5, 5, 5, 4), 96, "evaluated", 88.89),
            # Résilience : 4 réponses depuis res_q3 (EV_PRY_024), 4 oui → 5 ★ ; le score n'est plus suspendu.
            "PRY.MI": ((5, 5, 5, 3, 5), 94, "evaluated", 83.33),
            # 4 réponses sur 5 en digital (0 oui → 1 ★), innovation (4 oui → 5 ★) et résilience (2 oui → 3 ★).
            "PWR": ((5, 1, 5, 3, 3), 74, "evaluated", 83.33),
        }
        actual = {issuer: (tuple(row["effectiveStars"] for row in score["pillars"].values()),
                           score["globalScore"], score["status"], score["coveragePct"])
                  for issuer, score in self.scores().items()}
        self.assertEqual(actual, expected)

        # Le classeur contient des hypothèses synthétiques ; le moteur lit les données réelles d'Émilie.
        workbook = {"SU.PA": ((5, 5, 4, 5, 4), 93), "PRY.MI": ((4, 2, 4, 3, 3), 67)}
        differences = {issuer: [p for p, ours, theirs in zip(PILLARS, actual[issuer][0], stars) if ours != theirs]
                       for issuer, (stars, _) in workbook.items()}
        self.assertEqual(differences, {
            # inn_q3 : « non » par hypothèse dans le classeur, sans réponse dans les données réelles (4/5 → 4/4).
            "SU.PA": ["innovation"],
            # Exposition 56 % → 91,8 % ; checklists : réponses réelles différentes ;
            # résilience : 4 oui sur 4 réponses réelles (5 ★) contre 3 ★ par hypothèse dans le classeur.
            "PRY.MI": ["thematicExposure", "digitalMaturity", "innovation", "resilience"],
        })
        # Avec les étoiles du classeur, le moteur retrouve ses scores : l'écart vient des données, pas du calcul.
        # Quanta (PWR) n'est pas dans le classeur, aucune comparaison n'est possible.
        for issuer, (stars, total) in workbook.items():
            self.assertEqual(evaluate(issuer, ratings(*stars))["globalScore"], total)

    def test_unavailable_answer_is_not_a_no(self):
        for availability in ("missing", "notApplicable"):
            with self.subTest(availability):
                data = self.edited("SU.PA", "res_q4_backlog_1y", value=None, availability=availability)
                row = self.scores(data)["SU.PA"]["pillars"]["resilience"]
                self.assertEqual(row["effectiveStars"], 5)  # 4 oui sur 4, au lieu de 4 sur 5
                self.assertIn("4 réponses sur 5 : 4 oui, 0 non", row["justification"])

    def test_missing_mandatory_evidence_suspends_the_score(self):
        cases = ((self.edited("SU.PA", "thematic_revenue_share", value=None, availability="missing"),
                  "SU.PA", "thematicExposure"),
                 (self.edited("SU.PA", "thematic_revenue_share", evidenceIds=[]), "SU.PA", "thematicExposure"),
                 (self.edited("PWR", "operating_margin", value=None, availability="missing"),
                  "PWR", "financialStrength"),
                 (self.edited("PWR", "net_debt_to_ebitda", value=None, availability="missing"),
                  "PWR", "financialStrength"))
        for data, issuer, pillar in cases:
            with self.subTest(issuer=issuer, pillar=pillar):
                score = self.scores(data)[issuer]
                row = score["pillars"][pillar]
                self.assertEqual((row["effectiveStars"], row["contributionPoints"], row["status"]),
                                 (None, None, "missingEvidence"))
                self.assertEqual((score["globalScore"], score["status"]), (None, "missingEvidence"))

    def test_finance_source(self):
        universe = {"SU.PA": {"closeDate": "2026-12-11", "operatingMarginPercent": "4", "netDebtToEbitda": "5",
                              "evToEbitda": "10"}}
        scores = self.scores(universe=universe)
        finance = {issuer: score["pillars"]["financialStrength"] for issuer, score in scores.items()}
        self.assertEqual(finance["SU.PA"]["effectiveStars"], 1)  # universe.csv prime sur le rapport annuel
        self.assertEqual(finance["PRY.MI"]["evidenceIds"], ["EV_PRY_002", "EV_PRY_003"])
        # Une case vide dans universe.csv suspend la note : les deux sources ne sont pas mélangées.
        universe["SU.PA"]["netDebtToEbitda"] = ""
        self.assertIsNone(self.scores(universe=universe)["SU.PA"]["globalScore"])

    def test_simulated_company_never_cites_an_annual_report(self):
        data = copy.deepcopy(self.real)
        for proof in data["evidence"]:
            if proof["issuerId"] == "PWR":
                proof["sourceType"] = "simulated"
        source = lambda scores, issuer: scores[issuer]["pillars"]["financialStrength"]["justification"]
        self.assertIn("Source : rapport annuel.", source(self.scores(), "PWR"))
        self.assertIn("Source : données simulées.", source(self.scores(data), "PWR"))
        self.assertIn("Source : universe.csv.", source(self.scores(data), "SU.PA"))
        self.assertEqual(self.scores(data)["PWR"]["globalScore"], 74)  # seul le texte change
        # Sans aucun chiffre financier, l'origine reste signalée.
        for item in data["indicators"]:
            if item["issuerId"] == "PWR" and item["pillar"] == "financialStrength":
                item.update(value=None, availability="missing")
        self.assertIn("Donnée absente (données simulées)", source(self.scores(data), "PWR"))

    def test_innovation_question_1_uses_research_only(self):
        # Quanta : rd_to_revenue est notApplicable, inn_q1 reste sans réponse (methodology 4.5),
        # et le capex (2,14 %) passé à 50 % ne répond pas à la question.
        before = self.scores()["PWR"]["pillars"]["innovation"]
        row = self.scores(self.edited("PWR", "capex_to_revenue", value=50.0))["PWR"]["pillars"]["innovation"]
        for result in (before, row):
            self.assertIn("4 réponses sur 5 : 4 oui, 0 non. Sans réponse : inn_q1_rd_ge_4pct.", result["justification"])
        self.assertEqual(row["effectiveStars"], before["effectiveStars"])
        for share, stars in ((4.0, 5), (3.99, 4)):
            data = self.edited("SU.PA", "rd_to_revenue", value=share)
            question = next(i for i in data["indicators"]
                            if (i["issuerId"], i["metric"]) == ("SU.PA", "inn_q1_rd_ge_4pct"))
            question["value"] = "yes" if share >= 4 else "no"
            self.assertEqual(self.scores(data)["SU.PA"]["pillars"]["innovation"]["effectiveStars"], stars)
        with self.assertRaisesRegex(ValueError, "contredit la réponse"):
            self.scores(self.edited("SU.PA", "rd_to_revenue", value=1.0))

    def test_informative_indicators_do_not_change_scores(self):
        data = copy.deepcopy(self.real)
        informative = {"roic", "capex_to_revenue", "patent_count", "ai_mention_count", "ai_mentions_per_10k_words"}
        data["indicators"] = [i for i in data["indicators"] if i["metric"] not in informative]
        self.assertLess(len(data["indicators"]), len(self.real["indicators"]))
        self.assertEqual(self.scores(data), self.scores())

    def test_result_follows_the_contract(self):
        before = copy.deepcopy(self.real)
        result = score_snapshot(self.real, evaluated_at=WHEN)
        self.assertEqual(self.real, before)
        validate_type(result, DigitalLensSnapshot, "Scores réels")
        proofs = {e["evidenceId"]: (e["issuerId"], e["pillar"]) for e in result["evidence"]}
        self.assertEqual(len(proofs), len(result["evidence"]))
        official = load_public("pillar-weights.json")
        for score in result["scores"]:
            for pillar, row in score["pillars"].items():
                self.assertEqual(row["weightPct"], official[pillar])
                self.assertTrue(row["evidenceIds"] or row["status"] == "missingEvidence")
                for ref in row["evidenceIds"]:
                    self.assertEqual(proofs[ref], (score["issuerId"], pillar))

    def test_question_codes_match_the_data(self):
        codes = {i["metric"] for i in self.real["indicators"] if i["metric"][3:5] == "_q"}
        self.assertEqual(codes, {question for questions in CHECKLISTS.values() for question in questions})


if __name__ == "__main__":
    unittest.main()
