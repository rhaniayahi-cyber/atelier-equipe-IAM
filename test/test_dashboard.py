import subprocess
import threading
import unittest
from pathlib import Path

from backend.server import create_api_server
from backend.workshop import load_workshop


class DashboardTests(unittest.TestCase):
    def test_metrics_on_demo_data(self):
        # Node 24 imports frontend/dashboard/metrics.ts directly (see test/dashboard.mjs).
        server = create_api_server(load_workshop(), 0)
        with server:
            thread = threading.Thread(target=server.serve_forever)
            thread.start()
            try:
                base = f"http://127.0.0.1:{server.server_port}/"
                script = Path(__file__).with_name("dashboard.mjs")
                subprocess.run(["node", str(script), base], check=True, timeout=30)
            finally:
                server.shutdown()
                thread.join()

    def test_agents_briefing(self):
        # Node 24 checks the briefing window and the order of the Dashboard (see test/briefing.mjs).
        server = create_api_server(load_workshop(), 0)
        with server:
            thread = threading.Thread(target=server.serve_forever)
            thread.start()
            try:
                base = f"http://127.0.0.1:{server.server_port}/"
                script = Path(__file__).with_name("briefing.mjs")
                subprocess.run(["node", str(script), base], check=True, timeout=60)
            finally:
                server.shutdown()
                thread.join()

    def test_demo_mode_shows_the_three_real_holdings(self):
        # Node 24 checks the Demo mode on the real portfolio (see test/demo-mode.mjs).
        server = create_api_server(load_workshop(), 0)
        with server:
            thread = threading.Thread(target=server.serve_forever)
            thread.start()
            try:
                base = f"http://127.0.0.1:{server.server_port}/"
                script = Path(__file__).with_name("demo-mode.mjs")
                subprocess.run(["node", str(script), base], check=True, timeout=60)
            finally:
                server.shutdown()
                thread.join()

    def test_display_formats(self):
        # Node 24 checks the shared formats (see test/formats.mjs).
        server = create_api_server(load_workshop(), 0)
        with server:
            thread = threading.Thread(target=server.serve_forever)
            thread.start()
            try:
                base = f"http://127.0.0.1:{server.server_port}/"
                script = Path(__file__).with_name("formats.mjs")
                subprocess.run(["node", str(script), base], check=True, timeout=60)
            finally:
                server.shutdown()
                thread.join()

    def test_expected_proofs_match_the_scoring_engine(self):
        # The coverage "15/18" of the site reads its 18 from the same count as backend/scoring.py.
        from backend.scoring import EXPECTED_PROOFS
        display = Path(__file__).parents[1] / "frontend" / "shared" / "display.ts"
        self.assertIn(f"export const EXPECTED_PROOFS = {EXPECTED_PROOFS}\n", display.read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
