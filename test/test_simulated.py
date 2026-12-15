import copy
import csv
import hashlib
import unittest

from backend import simulate_companies
from backend.backtest import BACKTEST
from backend.importer import REAL, load_real
from backend.portfolio import POSITIONS, SIMULATED, UNIVERSE, build_portfolio, merge_simulated
from backend.workshop import ROOT

RATED = {"SU.PA", "PRY.MI", "PWR"}


def digest(folder):
    return {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(folder.iterdir()) if p.is_file()}


def rows(path):
    with path.open(encoding="utf-8", newline="") as file:
        return list(csv.DictReader(file))


class SimulatedCompaniesTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.before = {folder: digest(folder) for folder in (BACKTEST, REAL, SIMULATED)}
        cls.real = load_real()
        cls.simulated = load_real(SIMULATED)  # same checks as the real import
        cls.data = build_portfolio()

    def test_175_simulated_companies_clearly_flagged(self):
        companies = {c["issuerId"] for c in self.simulated["companies"]}
        self.assertEqual(len(companies), 175)
        self.assertFalse(companies & RATED)
        for evidence in self.simulated["evidence"]:
            if evidence["sourceType"] == "simulated":
                self.assertTrue(evidence["justification"].startswith("[simulated]"), evidence["evidenceId"])
                self.assertEqual(evidence["author"], "simulation")
                self.assertIn("not a real company disclosure", evidence["documentName"])
            else:
                # Only the real columns of universe.csv (margin, net debt / EBITDA) are not simulated.
                self.assertEqual(evidence["sourceType"], "dataset", evidence["evidenceId"])
                self.assertTrue(evidence["justification"].startswith("[reported]"))
        flagged = {e["issuerId"] for e in self.simulated["evidence"] if e["sourceType"] == "simulated"}
        self.assertEqual(flagged, companies)  # every simulated company gets the badge

    def test_simulated_ids_are_the_portfolio_ids(self):
        # Same three rules as backend/portfolio.py: universe ticker, else reviewed exception, else the ISIN.
        tickers = {row["isin"]: row["issuer_id"] for row in rows(UNIVERSE)}
        exceptions = {"US74762E1029": "PWR", "US8610121027": "STMPA.PA"}
        expected = {tickers.get(r["isin"]) or exceptions.get(r["isin"]) or r["isin"] for r in rows(POSITIONS)}
        simulated = {c["issuerId"]: c for c in self.simulated["companies"]}
        self.assertEqual(set(simulated), expected - RATED)
        self.assertEqual(set(simulated) | RATED, {c["issuerId"] for c in self.data["companies"]})
        self.assertEqual(sum(1 for i in simulated if i in tickers.values()), 18)
        for issuer, company in simulated.items():
            if issuer not in tickers.values():
                self.assertEqual(company["isin"], issuer)  # ISIN id: the ISIN of the company itself
        # Trap: Quanta Computer is simulated under its own ISIN, Quanta Services (PWR) stays real.
        self.assertEqual(simulated["TW0002382009"]["name"], "QUANTA COMPUTER INC.")
        self.assertNotIn("PWR", simulated)

    def test_three_real_companies_unchanged(self):
        for key, ident in (("companies", "issuerId"), ("indicators", "indicatorId"), ("evidence", "evidenceId")):
            # The engine adds its own universe.csv proof (EV_UNIVERSE_…): checked in test_portfolio.py.
            in_snapshot = {item[ident]: item for item in self.data[key] if item["issuerId"] in RATED
                           and not item.get("evidenceId", "").startswith("EV_UNIVERSE_")}
            self.assertEqual(in_snapshot, {item[ident]: item for item in self.real[key]}, key)
        self.assertFalse(any(e["sourceType"] == "simulated" for e in self.data["evidence"] if e["issuerId"] in RATED))

    def test_real_data_never_replaced(self):
        intruder = copy.deepcopy(self.simulated)
        intruder["companies"].append(dict(self.real["companies"][0]))
        with self.assertRaisesRegex(ValueError, "entreprise réelle"):
            merge_simulated(self.real, intruder)
        clash = copy.deepcopy(self.simulated)
        clash["indicators"][0]["indicatorId"] = self.real["indicators"][0]["indicatorId"]
        with self.assertRaisesRegex(ValueError, "donnée réelle"):
            merge_simulated(self.real, clash)
        unflagged = copy.deepcopy(self.simulated)
        first = next(e for e in unflagged["evidence"] if e["sourceType"] == "simulated")
        first["justification"] = "[reported] looks real"
        with self.assertRaisesRegex(ValueError, "non signalée"):
            merge_simulated(self.real, unflagged)

    def test_simulated_companies_scored_by_the_engine(self):
        scores = {s["issuerId"]: s for s in self.data["scores"]}
        self.assertEqual(len(scores), 178)
        simulated = {c["issuerId"] for c in self.simulated["companies"]}
        self.assertTrue(all(scores[i]["status"] == "evaluated" and scores[i]["globalScore"] is not None
                            for i in simulated))

    def test_files_unchanged_and_backtest_never_fed(self):
        # Building the portfolio only reads: the backtest, the real data and the simulated data are unchanged.
        for folder, before in self.before.items():
            self.assertEqual(digest(folder), before, folder)
        # The backtest never reads these data: backend/backtest.py does not refer to them.
        self.assertNotIn("simulated", (ROOT / "backend/backtest.py").read_text(encoding="utf-8"))
        # The generator writes only to data/digitallens/simulated (it reads the positions, the allowed direction).
        self.assertEqual(simulate_companies.OUTPUT, SIMULATED)

    def test_generator_is_deterministic(self):
        companies, indicators, evidence = simulate_companies.build()  # in memory, nothing written
        for name, generated in (("companies.csv", companies), ("indicators.csv", indicators),
                                ("evidence.csv", evidence)):
            self.assertEqual(rows(SIMULATED / name), [{k: str(v) for k, v in row.items()} for row in generated], name)


if __name__ == "__main__":
    unittest.main()
