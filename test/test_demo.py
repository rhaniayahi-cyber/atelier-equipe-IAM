import json
import unittest
from hashlib import sha256
from pathlib import Path
from typing import Literal, Union, get_args, get_origin

from backend.contracts import DigitalLensSnapshot

ROOT = Path(__file__).resolve().parents[1]
DEMO = ROOT / "data/digitallens/demo"
PILLARS = ("thematicExposure", "digitalMaturity", "innovation", "financialStrength", "resilience")
EXPECTED = {
    "DEMO_A": ([5, 3, 4, 4, 3], 80),
    "DEMO_B": ([4, 4, 3, 5, 4], 80),
    "DEMO_C": ([3, 5, 4, 3, 4], 73),
    "DEMO_D": ([5, 3, 4, None, 3], None),
}


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def matches(value, kind):
    """Contrôle récursif des types du contrat Python, y compris les null autorisés."""
    origin, args = get_origin(kind), get_args(kind)
    if origin is Union:
        return any(matches(value, option) for option in args)
    if origin is Literal:
        return any(type(value) is type(x) and value == x for x in args)
    if origin is list:
        return isinstance(value, list) and all(matches(x, args[0]) for x in value)
    if hasattr(kind, "__required_keys__"):
        fields = kind.__annotations__
        return (isinstance(value, dict) and value.keys() == fields.keys()
                and all(matches(value[k], t) for k, t in fields.items()))
    if kind is float:
        return type(value) in (float, int)
    return type(value) is kind


class DemoTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.base = read(DEMO / "snapshot.json")
        cls.variant = read(DEMO / "override.json")
        cls.weights = read(ROOT / "config/pillar-weights.json")

    def index(self, rows, key):
        result = {row[key]: row for row in rows}
        self.assertEqual(len(result), len(rows), key)
        self.assertTrue(all(result))
        return result

    def test_contract_and_positions(self):
        for data, ids in [(self.base, set(EXPECTED)), (self.variant, {"DEMO_A"})]:
            self.assertTrue(matches(data, DigitalLensSnapshot))
            self.assertTrue(data["simulated"])
            companies = self.index(data["companies"], "issuerId")
            self.assertEqual(set(companies), ids)
            self.assertEqual(set(self.index(data["positions"], "issuerId")), ids)
            for pos in data["positions"]:
                key = pos["issuerId"]
                self.assertTrue(pos["simulated"] and pos["inPortfolio"])
                self.assertGreater(pos["weightPct"], 0)
                self.assertEqual(pos["pocket"], "core" if key == "DEMO_C" else "satellite")
                self.assertIsNone(pos["momentumRank"])
                self.assertIsNone(companies[key]["isin"])
                self.assertIn("fictive", companies[key]["name"])

    def test_references(self):
        for data in (self.base, self.variant):
            companies = self.index(data["companies"], "issuerId")
            obs = self.index(data["indicators"], "indicatorId")
            sources = self.index(data["evidence"], "evidenceId")
            self.assertEqual(len(obs), 9 * len(companies))
            for key, source in sources.items():
                self.assertEqual(source["sourceType"], "simulated")
                self.assertIn("simulée", source["documentName"])
                self.assertIsNone(source["url"])
                self.assertTrue(source["author"].startswith("DEMO_"))
                self.assertTrue(source["justification"].strip())
                self.assertLessEqual(source["publishedOn"], source["collectedOn"])
                if source["indicatorId"] is not None:
                    self.assertIn(key, obs[source["indicatorId"]]["evidenceIds"])
            for key, item in obs.items():
                self.assertIn(item["issuerId"], companies)
                missing = key == "DEMO_D_netDebtToEbitda"
                self.assertEqual(item["value"] is None, missing)
                self.assertEqual(item["availability"], "missing" if missing else "available")
                self.assertEqual(len(item["evidenceIds"]), 0 if missing else 1)
                for ref in item["evidenceIds"]:
                    self.assertEqual(sources[ref]["indicatorId"], key)
                    for field in ("issuerId", "pillar"):
                        self.assertEqual(sources[ref][field], item[field])
            for score in data["scores"]:
                for pillar, row in score["pillars"].items():
                    refs = [k for k, src in sources.items()
                            if src["issuerId"] == score["issuerId"] and src["pillar"] == pillar
                            and (src["indicatorId"] or row["overrideId"])]
                    self.assertCountEqual(row["evidenceIds"], refs)
                    self.assertTrue(row["justification"].strip())
                    if row["status"] == "evaluated":
                        self.assertTrue(refs)

    def test_stars_and_contributions(self):
        self.assertCountEqual([s["issuerId"] for s in self.base["scores"]], EXPECTED.keys())
        for data in (self.base, self.variant):
            for score in self.index(data["scores"], "evaluationId").values():
                stars, total = EXPECTED[score["issuerId"]]
                revised = score["evaluationId"] == "EVAL_DEMO_A_REVISED"
                self.assertEqual(score["globalScore"], 84 if revised else total)
                self.assertEqual(score["status"], "missingEvidence" if total is None else "evaluated")
                self.assertEqual(score["coveragePct"], round(800 / 9, 2) if total is None else 100)
                self.assertEqual(set(score["pillars"]), set(PILLARS))
                contributions = []
                for p, initial in zip(PILLARS, stars):
                    row = score["pillars"][p]
                    changed = revised and p == "resilience"
                    n = 4 if changed else initial
                    self.assertEqual(row["overrideId"], "REV_DEMO_A" if changed else None)
                    self.assertEqual(row["initialStars"], initial)
                    self.assertEqual(row["effectiveStars"], n)
                    self.assertEqual(row["weightPct"], self.weights[p])
                    self.assertEqual(row["status"], "missingEvidence" if n is None else "evaluated")
                    points = row["contributionPoints"]
                    if n is None:
                        self.assertIsNone(points)
                    else:
                        self.assertIn(n, range(1, 6))
                        self.assertEqual(points * 5, self.weights[p] * n)
                    contributions.append(points)
                expected = None if None in contributions else sum(contributions)
                self.assertEqual(score["globalScore"], expected)

    def test_override_history(self):
        self.assertEqual(self.base["overrides"], [])
        event, = self.variant["overrides"]
        scores = self.index(self.variant["scores"], "evaluationId")
        self.assertEqual(len(scores), 2)
        old, new = scores[event["previousEvaluationId"]], scores[event["newEvaluationId"]]
        self.assertIn(old, self.base["scores"])
        self.assertEqual(event["issuerId"], "DEMO_A")
        self.assertEqual(old["issuerId"], new["issuerId"])
        self.assertEqual(event["pillar"], "resilience")
        self.assertEqual(event["overrideId"], new["pillars"]["resilience"]["overrideId"])
        self.assertEqual((event["previousStars"], event["newStars"]), (3, 4))
        self.assertEqual((event["previousGlobalScore"], event["newGlobalScore"]), (80, 84))
        self.assertEqual((old["globalScore"], new["globalScore"]), (80, 84))
        self.assertLess(old["evaluatedAt"], event["createdAt"])
        self.assertEqual(event["createdAt"], new["evaluatedAt"])
        self.assertTrue(event["justification"].strip())
        ref = event["newEvidenceId"]
        self.assertNotIn(ref, self.index(self.base["evidence"], "evidenceId"))
        self.assertIn(ref, new["pillars"]["resilience"]["evidenceIds"])
        source = self.index(self.variant["evidence"], "evidenceId")[ref]
        self.assertEqual(source["author"], event["author"])
        self.assertEqual(source["issuerId"], event["issuerId"])
        self.assertEqual(source["pillar"], event["pillar"])

    def test_scenarios(self):
        scores = self.index(self.base["scores"], "evaluationId")
        scenarios = self.index(self.base["scenarios"], "scenarioId")
        self.assertEqual(set(scenarios), {"THEME", "DEF"})
        for name, shift in [("THEME", 5), ("DEF", -5)]:
            weights = scenarios[name]["weightsPct"]
            self.assertEqual(sum(weights.values()), 100)
            expected = self.weights.copy()
            expected["thematicExposure"] += shift
            expected["resilience"] -= shift
            self.assertEqual(weights, expected)
            results = self.index(scenarios[name]["results"], "evaluationId")
            self.assertEqual(set(results), set(scores))
            for key, result in results.items():
                score = scores[key]
                if score["globalScore"] is None:
                    self.assertIsNone(result["simulatedScore"])
                    self.assertIsNone(result["deltaPoints"])
                else:
                    points = sum(weights[p] * score["pillars"][p]["effectiveStars"]
                                 for p in PILLARS) / 5
                    self.assertEqual(result["simulatedScore"], points)
                    self.assertEqual(result["deltaPoints"], points - score["globalScore"])

    def test_research_files_unchanged(self):
        fingerprints = {
            "README.md": "5323ec658af654eb47a0f2c50ccd406299ff97096645e69e8d7f44475e4ced26",
            "benchmark.csv": "fe434d5a9c367f322c19fb2a6049131685b8eb04bb2ba7398ab17fc611ac7b27",
            "positions.csv": "74aba32ca252980674c7af370c6d5cdcddbab3aea361d2218405ea405b439380",
            "universe.csv": "c84e7dbc03610a72901185350a7d97449019ba30c532faf68ef97b7f0a463c1c",
        }
        for name, digest in fingerprints.items():
            path = ROOT / "data/research" / name
            self.assertEqual(sha256(path.read_bytes()).hexdigest(), digest, name)
