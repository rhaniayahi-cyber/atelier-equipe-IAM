import contextlib
import filecmp
import io
import json
import subprocess
import tempfile
import threading
import unittest
from pathlib import Path
from unittest import mock

from backend import macro, simulate_companies
from backend.agents import AGENTS, load_journal, record_run
from backend.server import create_api_server
from backend.workshop import load_workshop

REPORT = {"agentId": "macro", "name": "Macro agent", "mode": "live", "ranAt": "2026-12-16T10:00:00Z", "status": "ok",
          "sources": ["ECB Data Portal"], "results": 2, "resultLabel": "2 rates", "feeds": ["Expected return"],
          "message": ""}
ECB = {"EST": "KEY,TIME_PERIOD,OBS_VALUE\nEST.B.EU000A2X2A25.WT,2026-12-15,2.443\n",
       "FM": "KEY,TIME_PERIOD,OBS_VALUE\nFM.D.U2.EUR.4F.KR.DFR.LEV,2026-12-16,2.5\n"}


class AgentJournalTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.folder = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def test_report_fields_and_order(self):
        record_run({**REPORT, "agentId": "news", "name": "News agent"}, self.folder)
        record_run(REPORT, self.folder)
        self.assertEqual([r["agentId"] for r in load_journal(self.folder)["reports"]], ["macro", "news"])
        self.assertEqual(load_journal(Path(self.tmp.name) / "none"), {"reports": []})  # never run: "Never run"
        for broken in ({**REPORT, "status": "failed"},           # a failed run has no result
                       {**REPORT, "mode": "offline"},
                       {**REPORT, "feeds": []},
                       {**REPORT, "ranAt": "16/12/2026"},
                       {k: v for k, v in REPORT.items() if k != "sources"}):
            with self.assertRaises(ValueError):
                record_run(broken, self.folder)

    def test_macro_run_is_logged_without_changing_its_rates(self):
        data = self.folder / "ecb-rates.json"

        def answer(key, base=None, timeout=None):
            return ECB[key.split(".")[0]]
        with mock.patch.object(macro, "MACRO", data), mock.patch.object(macro, "fetch", side_effect=answer), \
                contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(macro.main(["--update"], agents=self.folder), 0)
        saved = json.loads(data.read_text(encoding="utf-8"))
        report = load_journal(self.folder)["reports"][0]
        self.assertEqual((report["mode"], report["status"], report["results"]), ("live", "ok", len(saved["rates"])))
        self.assertIn("Expected return (risk-free rate)", report["feeds"])
        self.assertNotIn("agent", json.dumps(saved))  # the journal never enters the saved rates

    def test_simulation_run_is_logged_and_the_data_are_identical(self):
        output = self.folder / "simulated"
        output.mkdir()
        with mock.patch.object(simulate_companies, "OUTPUT", output), contextlib.redirect_stdout(io.StringIO()):
            simulate_companies.main(agents=self.folder / "agents")
        for name in ("companies.csv", "indicators.csv", "evidence.csv"):
            self.assertTrue(filecmp.cmp(output / name, simulate_companies.OUTPUT / name, shallow=False), name)
        report = load_journal(self.folder / "agents")["reports"][0]
        self.assertEqual((report["agentId"], report["mode"], report["results"]), ("ai", "simulation", 175))
        self.assertIn("AI score", report["feeds"])

    def test_saved_journal_is_valid(self):
        reports = load_journal()["reports"]
        self.assertLessEqual({r["agentId"] for r in reports}, {"macro", "ai", "news"})
        self.assertEqual(AGENTS.name, "agents")

    def test_agents_page_and_news_helpers(self):
        with create_api_server(load_workshop(), 0) as server:
            thread = threading.Thread(target=server.serve_forever)
            thread.start()
            try:
                base = f"http://127.0.0.1:{server.server_port}/"
                subprocess.run(["node", str(Path(__file__).with_name("agents.mjs")), base], check=True, timeout=60)
            finally:
                server.shutdown()
                thread.join()


if __name__ == "__main__":
    unittest.main()
