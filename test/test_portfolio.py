import csv
import json
import hashlib
import re
import subprocess
import tempfile
import threading
import unittest
from collections import Counter
from decimal import Decimal
from pathlib import Path
from unittest import mock
from urllib.request import urlopen

from backend.backtest import BACKTEST
from backend.digitallens import load_public
from backend.portfolio import (MAP, POSITIONS, UNIVERSE, build_portfolio, issuer_ids, read_exceptions,
                               validate_portfolio)
from backend.server import create_api_server
from backend.workshop import ROOT, load_workshop

REAL_COMPANIES = ROOT / "data/digitallens/real/companies.csv"
RATED = {"SU.PA", "PRY.MI", "PWR"}
# The two reviewed exceptions: ISIN of the backtest line not in universe.csv.
EXCEPTIONS = {"US74762E1029": "PWR", "US8610121027": "STMPA.PA"}
QUANTA_COMPUTER = "TW0002382009"


def expected_id(isin, tickers):
    """The rule, written again independently: universe ticker, else reviewed exception, else the ISIN."""
    return tickers.get(isin) or EXCEPTIONS.get(isin) or isin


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

    def test_stable_ids_by_isin(self):
        source = rows(POSITIONS)
        universe = rows(UNIVERSE)
        tickers = {row["isin"]: row["issuer_id"] for row in universe}
        self.assertEqual(len({row["isin"] for row in source}), 179)
        # Positions keep the order of the backtest: each id follows the three rules.
        ids = [p["issuerId"] for p in self.data["positions"]]
        self.assertEqual(ids, [expected_id(row["isin"], tickers) for row in source])
        rule = Counter("universe" if row["isin"] in tickers else "exception" if row["isin"] in EXCEPTIONS
                       else "isin" for row in source)
        self.assertEqual(rule, {"universe": 20, "exception": 2, "isin": 157})
        # The backtest ids are never a key, and an ISIN id is the ISIN of the company.
        self.assertFalse([i for i in ids if re.match(r"(IXN|GRID|STA)-", i)])
        companies = {c["issuerId"]: c for c in self.data["companies"]}
        for row in source:
            issuer = expected_id(row["isin"], tickers)
            if issuer == row["isin"]:
                self.assertEqual(companies[issuer]["isin"], row["isin"])
        # Same id whatever the backtest id or the pocket: a company moving pocket keeps its id.
        moved = [dict(row, id="IXN-999", pocket="Core") for row in source]
        universe_by_id = {row["issuer_id"]: row for row in universe}
        self.assertEqual(issuer_ids(moved, universe_by_id, EXCEPTIONS), issuer_ids(source, universe_by_id, EXCEPTIONS))

    def test_quanta_computer_is_not_pwr(self):
        by_isin = {row["isin"]: row for row in rows(POSITIONS)}
        self.assertEqual(by_isin[QUANTA_COMPUTER]["company"], "QUANTA COMPUTER INC.")
        pwr = [p for p in self.data["positions"] if p["issuerId"] == "PWR"]
        self.assertEqual([(p["pocket"], p["weightPct"]) for p in pwr], [("satellite", 0.2083)])
        computer = [p for p in self.data["positions"] if p["issuerId"] == QUANTA_COMPUTER]
        self.assertEqual([(p["pocket"], p["weightPct"]) for p in computer], [("core", 0.4987)])
        self.assertEqual(next(c for c in self.data["companies"] if c["issuerId"] == QUANTA_COMPUTER)["country"], "TW")

    def test_exceptions_reviewed_and_checked(self):
        mapping = rows(MAP)
        self.assertEqual({row["isin"]: row["issuer_id"] for row in mapping}, EXCEPTIONS)
        backtest = {row["isin"]: row for row in rows(POSITIONS)}
        universe = {row["issuer_id"]: row for row in rows(UNIVERSE)}
        real = {row["issuer_id"]: row for row in rows(REAL_COMPANIES)}
        for row in mapping:
            self.assertEqual((row["match"], row["reason"], row["checked_by"]),
                             ("manual", "ISIN not in universe", "pending-review"))
            self.assertEqual((row["backtest_id"], row["backtest_name"]),
                             (backtest[row["isin"]]["id"], backtest[row["isin"]]["company"]))
            self.assertEqual(row["issuer_name"], (universe.get(row["issuer_id"]) or real[row["issuer_id"]])["name"])
        # The import refuses a useless exception (ISIN already in universe.csv) and a trap (Quanta Computer → PWR).
        header = "backtest_id,isin,backtest_name,issuer_id,issuer_name,match,reason,checked_by\n"
        for bad, message in (
            ("GRID-331,FR0000121972,SCHNEIDER ELECTRIC SE,SU.PA,Schneider Electric S.E.,manual,ISIN not in universe,x",
             "universe.csv"),
            ("GRID-322,US74762E1029,QUANTA SERVICES INC,PWR,\"Quanta Services, Inc.\",manual,ISIN not in universe,x\n" * 2,
             "deux fois"),
            ("GRID-322,US74762E1029,QUANTA SERVICES INC,PWR,Quanta Computer Inc.,manual,ISIN not in universe,x",
             "nom"),
        ):
            with tempfile.NamedTemporaryFile("w", suffix=".csv", delete=False) as file:
                file.write(header + bad.rstrip("\n") + "\n")
            try:
                with mock.patch("backend.portfolio.MAP", Path(file.name)), self.assertRaisesRegex(ValueError, message):
                    read_exceptions(rows(POSITIONS), universe, real)
            finally:
                Path(file.name).unlink()

    def test_companies(self):
        companies = {c["issuerId"]: c for c in self.data["companies"]}
        real = {row["issuer_id"] for row in rows(REAL_COMPANIES)}
        self.assertTrue(RATED <= set(companies) and real == RATED)
        self.assertEqual(companies["SAP.DE"]["isin"], "DE0007164600")
        self.assertEqual(companies["STMPA.PA"]["isin"], "NL0000226223")
        self.assertEqual(companies["KYG9830T1067"], {
            "issuerId": "KYG9830T1067", "name": "XIAOMI CORPORATION", "ticker": None, "isin": "KYG9830T1067",
            "country": "KY", "sector": None, "currency": None, "description": None})

    def test_every_company_pending_until_the_scoring_engine(self):
        # 90 + 71 real records for the 3 rated companies, 3,500 + 3,500 simulated for the 175 others.
        self.assertEqual(len(self.data["indicators"]), 90 + 3500)
        self.assertEqual(len(self.data["evidence"]), 71 + 3500)
        scores = self.data["scores"]
        self.assertEqual(len(scores), 178)
        self.assertEqual({s["issuerId"] for s in scores}, {c["issuerId"] for c in self.data["companies"]})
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
                    self.assertEqual(len(json.loads(response.read())["positions"]), 179)
                script = Path(__file__).with_name("portfolio.mjs")
                subprocess.run(["node", str(script), base], check=True, timeout=30)
            finally:
                server.shutdown()
                thread.join()


if __name__ == "__main__":
    unittest.main()
