import re
import subprocess
import tempfile
import threading
import unittest
from contextlib import contextmanager
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from backend.backtest import BACKTEST, FILES, export_backtest
from backend.server import create_api_server
from backend.workshop import ROOT, load_workshop


@contextmanager
def serve(server):
    with server:
        thread = threading.Thread(target=server.serve_forever)
        thread.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}/"
        finally:
            server.shutdown()
            thread.join()


class BacktestTests(unittest.TestCase):
    def test_eleven_files_served_read_only_and_unchanged(self):
        self.assertEqual(len(FILES), 11)
        # Only the listed CSV are published: LISEZMOI.md stays in the repository.
        self.assertEqual({p.name for p in BACKTEST.glob("*.csv")}, {p.name for p in FILES.values()})
        with serve(create_api_server(load_workshop(), 0)) as base:
            for name, path in FILES.items():
                with urlopen(base + "api/" + name, timeout=5) as response:
                    self.assertEqual(response.headers["Content-Type"], "text/csv; charset=utf-8")
                    self.assertEqual(response.read(), path.read_bytes(), name)
                with self.assertRaises(HTTPError) as error:
                    urlopen(Request(base + "api/" + name, method="POST"), timeout=5)
                self.assertEqual(error.exception.code, 405)
            for missing in ("api/backtest/LISEZMOI.md", "api/backtest/../digitallens.json", "api/backtest/"):
                with self.assertRaises(HTTPError) as error:
                    urlopen(base + missing, timeout=5)
                self.assertEqual(error.exception.code, 404, missing)
            # Other routes still answer.
            with urlopen(base + "api/digitallens.json", timeout=5) as response:
                self.assertEqual(response.headers["Content-Type"], "application/json; charset=utf-8")
            script = Path(__file__).with_name("backtest.mjs")
            subprocess.run(["node", str(script), base], check=True, timeout=30)

    def test_nav_monthly_has_145_lines(self):
        lines = FILES["backtest/nav_monthly.csv"].read_text(encoding="utf-8").splitlines()
        self.assertEqual(len(lines), 145)
        self.assertEqual(lines[0], "month,fund,fund_unhedged,msci_world")

    def test_export_for_github_pages(self):
        with tempfile.TemporaryDirectory() as tmp:
            export_backtest(Path(tmp))
            exported = sorted(p.relative_to(tmp).as_posix() for p in Path(tmp).rglob("*") if p.is_file())
            self.assertEqual(exported, sorted(FILES))
            for name, path in FILES.items():
                self.assertEqual((Path(tmp) / name).read_bytes(), path.read_bytes())

    def test_backtest_stays_separate_from_digitallens(self):
        # Read-only rule: only the server, the export, the real portfolio (which reads the positions)
        # and the Backtest page use these files. No DigitalLens module writes them.
        backend = {p.name for p in (ROOT / "backend").glob("*.py")
                   if re.search(r"from \.backtest import|from \. import backtest|import backend\.backtest|data/backtest",
                                p.read_text(encoding="utf-8")) and p.name != "backtest.py"}
        self.assertEqual(backend, {"server.py", "__main__.py", "portfolio.py", "simulate_companies.py"})
        portfolio = (ROOT / "backend" / "portfolio.py").read_text(encoding="utf-8")
        self.assertNotRegex(portfolio, r"write_|\.write\(|open\([^)]*[\"'][wa]")
        frontend = {p.relative_to(ROOT / "frontend").as_posix() for p in (ROOT / "frontend").rglob("*.ts")
                    if "loadBacktestFile" in p.read_text(encoding="utf-8")}
        self.assertEqual(frontend, {"shared/api.ts", "backtest/backtest.ts"})


if __name__ == "__main__":
    unittest.main()
