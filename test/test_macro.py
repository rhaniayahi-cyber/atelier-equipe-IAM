import contextlib
import io
import json
import tempfile
import threading
import time
import unittest
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest import mock
from urllib.error import URLError

from backend import macro
from backend.digitallens import load_public
from backend.macro import DFR, ESTR, MacroError, load_macro, parse_rate, update, validate_macro

NOW = datetime(2026, 12, 16, 10, 0, tzinfo=timezone.utc)
HEADER = "KEY,FREQ,TIME_PERIOD,OBS_VALUE,OBS_STATUS"
# Answers recorded from the ECB Data Portal (format=csvdata), trimmed to the columns we read.
ANSWERS = {
    "/EST/B.EU000A2X2A25.WT": f"{HEADER}\n{ESTR},B,2026-12-15,2.443,A\n",
    "/FM/D.U2.EUR.4F.KR.DFR.LEV": f"{HEADER}\n{DFR},D,2026-12-16,2.5,A\n",
}


@contextlib.contextmanager
def fake_ecb(answers=ANSWERS, status=200, delay=0):
    """Local stand-in for the ECB Data Portal: npm test never reaches the Internet."""
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            time.sleep(delay)
            body = answers.get(self.path.split("?")[0], "").encode()
            self.send_response(status)
            self.send_header("Content-Type", "text/csv")
            self.end_headers()
            try:
                self.wfile.write(body)
            except OSError:
                pass

        def log_message(self, *args):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{server.server_port}/"
    finally:
        server.shutdown()
        server.server_close()


class MacroTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.path = Path(self.tmp.name) / "ecb-rates.json"

    def tearDown(self):
        self.tmp.cleanup()

    def test_update_saves_rates_with_source_and_date(self):
        with fake_ecb() as base:
            data = update(self.path, base=base, now=NOW)
        saved = json.loads(self.path.read_text(encoding="utf-8"))
        self.assertEqual(saved, data)
        self.assertEqual(saved["retrievedAt"], "2026-12-16T10:00:00Z")
        self.assertEqual(saved["riskFreeSeries"], ESTR)
        self.assertFalse(saved["simulated"])
        rates = {r["seriesKey"]: r for r in saved["rates"]}
        self.assertEqual((rates[ESTR]["valuePct"], rates[ESTR]["observedOn"]), (2.443, "2026-12-15"))
        self.assertEqual((rates[DFR]["valuePct"], rates[DFR]["observedOn"]), (2.5, "2026-12-16"))
        # The saved address is the official one, even when the answer came from the stand-in.
        self.assertTrue(rates[ESTR]["url"].startswith("https://data-api.ecb.europa.eu/service/data/EST/"))

    def test_a_failed_update_keeps_the_previous_file(self):
        with fake_ecb() as base:
            update(self.path, base=base, now=NOW)
        before = self.path.read_bytes()
        broken = dict(ANSWERS)
        cases = {
            "HTTP 500": dict(status=500),
            "timeout": dict(delay=1.5),
            "not a CSV": dict(answers={**broken, "/FM/D.U2.EUR.4F.KR.DFR.LEV": "<html>maintenance</html>"}),
            "absurd rate": dict(answers={**broken, "/EST/B.EU000A2X2A25.WT": f"{HEADER}\n{ESTR},B,2026-12-15,245,A\n"}),
            "future date": dict(answers={**broken, "/EST/B.EU000A2X2A25.WT": f"{HEADER}\n{ESTR},B,2027-01-04,2.4,A\n"}),
            "wrong series": dict(answers={**broken, "/EST/B.EU000A2X2A25.WT": f"{HEADER}\n{DFR},D,2026-12-15,2.5,A\n"}),
            "two rows": dict(answers={**broken, "/FM/D.U2.EUR.4F.KR.DFR.LEV":
                                      f"{HEADER}\n{DFR},D,2026-12-15,2.5,A\n{DFR},D,2026-12-16,2.5,A\n"}),
        }
        for label, options in cases.items():
            with self.subTest(label), fake_ecb(**options) as base:
                with self.assertRaises(MacroError):
                    update(self.path, base=base, timeout=0.5, now=NOW)
                self.assertEqual(self.path.read_bytes(), before)
                self.assertFalse(self.path.with_suffix(".tmp").exists())
        with self.assertRaises(MacroError):  # nobody listening: no Internet
            update(self.path, base="http://127.0.0.1:9/", timeout=0.5, now=NOW)
        self.assertEqual(self.path.read_bytes(), before)

    def test_command_says_the_file_is_kept(self):
        with fake_ecb() as base:
            update(self.path, base=base, now=NOW)
        before = self.path.read_bytes()
        stderr = io.StringIO()
        with mock.patch.object(macro, "MACRO", self.path), \
                mock.patch.object(macro, "fetch", side_effect=URLError("no network")), \
                contextlib.redirect_stderr(stderr):
            # The journal goes to the temporary folder, never to data/digitallens/agents.
            self.assertEqual(macro.main(["--update"], agents=self.path.parent / "agents"), 1)
        self.assertIn("Le fichier précédent est conservé (2026-12-16T10:00:00Z)", stderr.getvalue())
        self.assertEqual(self.path.read_bytes(), before)

    def test_no_file_means_unavailable_never_zero(self):
        data = load_macro(self.path)
        self.assertEqual(data["rates"], [])
        self.assertIsNone(data["retrievedAt"])
        validate_macro(data)

    def test_refused_values(self):
        with self.assertRaisesRegex(ValueError, "absurde"):
            parse_rate(f"{HEADER}\n{ESTR},B,2026-12-15,-3,A\n", ESTR)
        with self.assertRaisesRegex(ValueError, "illisible"):
            parse_rate(f"{HEADER}\n{ESTR},B,2026-12-15,,A\n", ESTR)
        good = load_macro(self.path)
        with self.assertRaises(ValueError):
            validate_macro({**good, "rates": [], "riskFreeSeries": DFR})

    def test_saved_file_is_valid(self):
        if macro.MACRO.exists():
            data = load_macro()
            self.assertIn(ESTR, {r["seriesKey"] for r in data["rates"]})

    def test_site_and_build_never_call_the_ecb(self):
        # The server and the export read the saved file: any network access here is an error.
        with mock.patch("urllib.request.urlopen", side_effect=AssertionError("network")), \
                mock.patch.object(macro, "urlopen", side_effect=AssertionError("network")):
            self.assertEqual(load_public("digitallens-macro.json")["riskFreeSeries"], ESTR)
            self.assertEqual(len(load_public("digitallens-ai.json")["profiles"]), 178)


if __name__ == "__main__":
    unittest.main()
