import subprocess
import threading
import unittest
from pathlib import Path

from backend.server import create_api_server
from backend.workshop import load_workshop


class InvestmentTests(unittest.TestCase):
    def test_largest_sector_gaps(self):
        # Node 24 imports frontend/dashboard/sector-gaps.ts directly (see test/investment.mjs).
        server = create_api_server(load_workshop(), 0)
        with server:
            thread = threading.Thread(target=server.serve_forever)
            thread.start()
            try:
                base = f"http://127.0.0.1:{server.server_port}/"
                script = Path(__file__).with_name("investment.mjs")
                subprocess.run(["node", str(script), base], check=True, timeout=60)
            finally:
                server.shutdown()
                thread.join()


if __name__ == "__main__":
    unittest.main()
