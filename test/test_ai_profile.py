import copy
import csv
import hashlib
import subprocess
import tempfile
import threading
import unittest
from decimal import Decimal
from pathlib import Path

from backend import simulate_ai_factor
from backend.ai_profile import (FACTORS, build_ai, capped, expected_return, load_model, quadrant, read_factors,
                                validate_ai)
from backend.backtest import BACKTEST
from backend.macro import ESTR, unavailable
from backend.portfolio import build_portfolio
from backend.server import create_api_server
from backend.workshop import ROOT, load_workshop

MACRO = {"source": "ECB Data Portal", "retrievedAt": "2026-12-16T10:00:00Z", "riskFreeSeries": ESTR,
         "simulated": False, "rates": [{"seriesKey": ESTR, "name": "Euro short-term rate (€STR)", "valuePct": 2.443,
                                        "observedOn": "2026-12-15", "url": "https://data-api.ecb.europa.eu/"}]}
RATED = {"SU.PA", "PRY.MI", "PWR"}


def digest(folder):
    return {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(folder.iterdir()) if p.is_file()}


class AiProfileTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.backtest = digest(BACKTEST)
        cls.snapshot = build_portfolio()
        cls.untouched = copy.deepcopy(cls.snapshot)
        cls.data = build_ai(cls.snapshot, MACRO)
        cls.profiles = {p["issuerId"]: p for p in cls.data["profiles"]}

    def test_control_cases_on_real_data(self):
        # docs/ai-and-return.md, section 2.
        cases = {
            "SU.PA": (Decimal(50) + Decimal(30) * Decimal("0.637") + Decimal(20) * Decimal("5.9") / 15, 3, False),
            "PRY.MI": ((Decimal(50) + Decimal(30) * Decimal("0.293")) / 80 * 100, 2, True),
            "PWR": (Decimal(30) * Decimal("0.037") / 80 * 100, 2, True),
        }
        for issuer, (expected, used, partial) in cases.items():
            with self.subTest(issuer):
                profile = self.profiles[issuer]
                self.assertAlmostEqual(profile["aiScore"], float(expected), places=9)
                self.assertEqual((profile["aiScoreComponents"], profile["aiScorePartial"]), (used, partial))
                self.assertEqual(profile["aiScoreOrigin"], "real")
                self.assertEqual("Partial" in profile["aiScoreJustification"], partial)
        self.assertEqual(round(self.profiles["SU.PA"]["aiScore"], 2), 76.98)
        self.assertEqual(round(self.profiles["PRY.MI"]["aiScore"], 2), 73.49)
        self.assertEqual(round(self.profiles["PWR"]["aiScore"], 2), 1.39)

    def test_scales_are_capped(self):
        self.assertEqual(capped(5, 10), Decimal("0.5"))
        self.assertEqual(capped(10, 10), 1)
        self.assertEqual(capped(26.6, 15), 1)

    def test_missing_component_is_never_zero(self):
        model = load_model()
        without = copy.deepcopy(self.snapshot)
        drop = {"SU.PA": {"dig_q1_ai_production", "dig_q3_automated_ops"}}  # 2 answers left: no Adoption
        without["indicators"] = [i for i in without["indicators"]
                                 if not (i["issuerId"] == "SU.PA" and i["metric"] in drop["SU.PA"])]
        profile = next(p for p in build_ai(without, MACRO, model)["profiles"] if p["issuerId"] == "SU.PA")
        self.assertEqual((profile["aiScore"], profile["aiScoreOrigin"], profile["aiScoreComponents"]), (None, None, 2))
        self.assertIn("Insufficient evidence", profile["aiScoreJustification"])
        self.assertIsNone(profile["quadrant"])
        # Adoption alone is not enough: at least 2 components.
        alone = copy.deepcopy(self.snapshot)
        alone["indicators"] = [i for i in alone["indicators"] if not (i["issuerId"] == "SU.PA" and i["metric"]
                               in {"ai_mentions_per_10k_words", "rd_to_revenue"})]
        profile = next(p for p in build_ai(alone, MACRO, model)["profiles"] if p["issuerId"] == "SU.PA")
        self.assertEqual((profile["aiScore"], profile["aiScoreComponents"]), (None, 1))

    def test_origin_follows_the_evidence(self):
        self.assertEqual({self.profiles[i]["aiScoreOrigin"] for i in RATED}, {"real"})
        others = [p for i, p in self.profiles.items() if i not in RATED]
        self.assertEqual(len(others), 175)
        self.assertEqual({p["aiScoreOrigin"] for p in others}, {"simulated"})
        self.assertEqual({p["aiFactorOrigin"] for p in self.profiles.values()}, {"simulated"})

    def test_expected_return(self):
        su = self.profiles["SU.PA"]
        self.assertEqual(su["aiFactor"], 0.55)
        self.assertEqual(su["expectedReturnPct"], 5.193)  # 2.443 + 0.55 × 5, exactly
        self.assertEqual(su["returnScenarios"], [{"premiumPct": 3, "expectedReturnPct": 4.093},
                                                 {"premiumPct": 5, "expectedReturnPct": 5.193},
                                                 {"premiumPct": 7, "expectedReturnPct": 6.293}])
        self.assertEqual(su["expectedReturnOrigin"], "simulated")  # the AI factor is simulated
        self.assertIsNone(expected_return(None, 1.2, 5))
        self.assertIsNone(expected_return(2.4, None, 5))
        offline = build_ai(self.snapshot, unavailable())
        self.assertIsNone(offline["riskFree"])
        self.assertTrue(all(p["expectedReturnPct"] is None and p["expectedReturnOrigin"] is None
                            and all(s["expectedReturnPct"] is None for s in p["returnScenarios"])
                            for p in offline["profiles"]))

    def test_quadrant_thresholds_include_the_lower_bound(self):
        model = load_model()
        self.assertEqual((model["quadrantScore"], model["quadrantFactor"]), (50, 1.0))
        self.assertEqual(quadrant(50, 1.0, model), "pricedIn")
        self.assertEqual(quadrant(50, 0.99, model), "opportunity")
        self.assertEqual(quadrant(49.99, 1.0, model), "bubbleRisk")
        self.assertEqual(quadrant(49.99, 0.99, model), "outsideTheme")
        self.assertIsNone(quadrant(None, 1.2, model))
        self.assertEqual(self.profiles["SU.PA"]["quadrant"], "opportunity")
        self.assertEqual(self.profiles["PWR"]["quadrant"], "outsideTheme")

    def test_model_and_premium(self):
        model = load_model()
        self.assertEqual(model["aiScoreWeights"], {"adoption": 50, "discourse": 30, "researchAndDevelopment": 20})
        self.assertEqual((model["aiPremiumPct"], model["aiPremiumVariantsPct"]), (5, [3, 5, 7]))
        self.assertEqual(model["riskFreeSeries"], ESTR)
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "model.json"
            path.write_text((ROOT / "config/ai-model.json").read_text().replace('"adoption": 50', '"adoption": 60'))
            with self.assertRaisesRegex(ValueError, "faire 100"):
                load_model(path)

    def test_simulated_factor_file(self):
        factors = read_factors()
        self.assertEqual(set(factors), {c["issuerId"] for c in self.snapshot["companies"]})
        self.assertEqual(len(factors), 178)
        with FACTORS.open(encoding="utf-8", newline="") as file:
            self.assertEqual(list(csv.DictReader(file)), simulate_ai_factor.build())  # deterministic
        # The draw never looks at the AI score: the quadrant table is not decided in advance.
        self.assertNotIn("ai_profile", Path(simulate_ai_factor.__file__).read_text(encoding="utf-8"))
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "ai-factor.csv"
            text = FACTORS.read_text(encoding="utf-8").replace(",simulated,[simulated]", ",marketData,[reported]", 1)
            path.write_text(text, encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "non signalé"):
                read_factors(path)

    def test_validator_refuses_a_zero_for_a_missing_score(self):
        broken = copy.deepcopy(self.data)
        missing = next(p for p in broken["profiles"] if p["issuerId"] == "SU.PA")
        missing.update(aiScore=None)
        with self.assertRaisesRegex(ValueError, "origine du score"):
            validate_ai(broken)

    def test_read_only(self):
        # Nothing flows back: the pillar scores, the snapshot and the backtest files are unchanged.
        self.assertEqual(self.snapshot, self.untouched)
        self.assertEqual(digest(BACKTEST), self.backtest)

    def test_served_and_read_by_the_site(self):
        with create_api_server(load_workshop(), 0) as server:
            thread = threading.Thread(target=server.serve_forever)
            thread.start()
            try:
                base = f"http://127.0.0.1:{server.server_port}/"
                subprocess.run(["node", str(Path(__file__).with_name("ai.mjs")), base], check=True, timeout=60)
            finally:
                server.shutdown()
                thread.join()


if __name__ == "__main__":
    unittest.main()
