import csv
import hashlib
import subprocess
import threading
import unittest
from collections import Counter
from decimal import Decimal
from pathlib import Path
from urllib.request import urlopen

from backend.backtest import BACKTEST
from backend.digitallens import load_public
from backend.portfolio import MAP, POSITIONS, UNIVERSE, build_portfolio, validate_portfolio
from backend.server import create_api_server
from backend.workshop import ROOT, load_workshop

REAL_COMPANIES = ROOT / "data/digitallens/real/companies.csv"
RATED = {"SU.PA", "PRY.MI", "PWR"}
MANUAL = {"SU.PA", "TRN.MI", "EDP.LS", "STMPA.PA", "PWR"}
# Country of the backtest differs from universe.csv only for these companies (checked by hand).
COUNTRY_EXCEPTIONS = {"STMPA.PA": ("NL", "CH")}


def rows(path):
    with path.open(encoding="utf-8", newline="") as file:
        return list(csv.DictReader(file))


def digest(folder):
    return {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(folder.iterdir())}


class PortfolioTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.before = digest(BACKTEST)
        cls.data = build_portfolio()

    def test_backtest_files_are_only_read(self):
        self.assertEqual(digest(BACKTEST), self.before)

    def test_179_positions_with_weights_in_percent(self):
        positions = self.data["positions"]
        self.assertEqual(len(positions), 179)
        source = rows(POSITIONS)
        # weight 0.068409 (decimal) → weightPct 6.8409 (%), exactly, in the order of the backtest.
        for row, position in zip(source, positions):
            self.assertEqual(Decimal(str(position["weightPct"])), Decimal(row["weight"]) * 100)
        total = sum(Decimal(str(p["weightPct"])) for p in positions)
        self.assertEqual(total, Decimal("100.0003"))  # rounding of the backtest, never rescaled
        pockets = Counter()
        for p in positions:
            pockets[p["pocket"]] += Decimal(str(p["weightPct"]))
        self.assertEqual(pockets, {"core": Decimal("45.9923"), "satellite": Decimal("47.1671"),
                                   "startup": Decimal("6.8409")})
        self.assertTrue(all(p["portfolioDate"] == "2026-11-30" and p["inPortfolio"] and p["simulated"] is False
                            and p["momentumRank"] is None and p["eligible"] is None for p in positions))

    def test_one_company_in_two_pockets(self):
        st = [p for p in self.data["positions"] if p["issuerId"] == "STMPA.PA"]
        self.assertEqual([(p["pocket"], p["weightPct"]) for p in st], [("core", 0.2794), ("satellite", 0.1805)])
        keys = Counter((p["issuerId"], p["portfolioDate"], p["pocket"]) for p in self.data["positions"])
        self.assertEqual(max(keys.values()), 1)
        self.assertEqual(len(self.data["companies"]), 178)
        duplicate = dict(self.data, positions=self.data["positions"] + [st[0]])
        with self.assertRaises(ValueError):
            validate_portfolio(duplicate)

    def test_issuer_map(self):
        mapping = rows(MAP)
        universe = {row["issuer_id"]: row for row in rows(UNIVERSE)}
        real = {row["issuer_id"]: row for row in rows(REAL_COMPANIES)}
        backtest = {row["id"]: row for row in rows(POSITIONS)}
        self.assertEqual(len(mapping), 22)
        self.assertEqual(len({row["backtest_id"] for row in mapping}), 22)
        for row in mapping:
            target = row["issuer_id"]
            source = universe.get(target) or real[target]
            self.assertEqual(row["issuer_name"], source["name"], target)
            self.assertEqual(row["backtest_name"], backtest[row["backtest_id"]]["company"])
            country = backtest[row["backtest_id"]]["country"]
            self.assertEqual((country, source["country"]) if country != source["country"] else None,
                             COUNTRY_EXCEPTIONS.get(target), target)
            self.assertEqual(row["match"] == "manual", target in MANUAL, target)
            self.assertEqual(row["checked_by"] == "pending-review", target in MANUAL, target)
        by_id = {row["backtest_id"]: row["issuer_id"] for row in mapping}
        # Traps: Quanta Services is PWR, Quanta Computer (Taiwan) is another company.
        self.assertEqual(by_id["GRID-322"], "PWR")
        self.assertNotIn("IXN-152", by_id)
        self.assertEqual(by_id["GRID-331"], "SU.PA")
        self.assertEqual(by_id["GRID-319"], "PRY.MI")

    def test_companies(self):
        companies = {c["issuerId"]: c for c in self.data["companies"]}
        real = {row["issuer_id"] for row in rows(REAL_COMPANIES)}
        self.assertTrue(RATED <= set(companies) and real == RATED)
        self.assertEqual(companies["SAP.DE"]["isin"], "DE0007164600")
        self.assertEqual(companies["IXN-205"], {
            "issuerId": "IXN-205", "name": "XIAOMI CORPORATION", "ticker": None, "isin": None,
            "country": "KY", "sector": None, "currency": None, "description": None})

    def test_rated_companies_pending_and_no_score_elsewhere(self):
        self.assertEqual(len(self.data["indicators"]), 90)
        self.assertEqual(len(self.data["evidence"]), 71)
        scores = self.data["scores"]
        self.assertEqual({s["issuerId"] for s in scores}, RATED)
        for score in scores:
            self.assertEqual((score["status"], score["globalScore"], score["coveragePct"]), ("pending", None, None))
            self.assertTrue(all(p["status"] == "pending" and p["effectiveStars"] is None
                                and p["contributionPoints"] is None for p in score["pillars"].values()))
        weights = load_public("pillar-weights.json")
        self.assertEqual({k: v["weightPct"] for k, v in scores[0]["pillars"].items()}, weights)

    def test_served_and_read_by_the_site(self):
        with create_api_server(load_workshop(), 0) as server:
            thread = threading.Thread(target=server.serve_forever)
            thread.start()
            try:
                base = f"http://127.0.0.1:{server.server_port}/"
                with urlopen(base + "api/digitallens-portfolio.json", timeout=10) as response:
                    self.assertEqual(response.status, 200)
                script = Path(__file__).with_name("portfolio.mjs")
                subprocess.run(["node", str(script), base], check=True, timeout=30)
            finally:
                server.shutdown()
                thread.join()


if __name__ == "__main__":
    unittest.main()
