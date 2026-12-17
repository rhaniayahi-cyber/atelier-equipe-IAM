import subprocess
import threading
import unittest
from pathlib import Path

from backend.server import create_api_server
from backend.workshop import load_workshop


class CompanySheetTests(unittest.TestCase):
    def test_company_sheet_data(self):
        # Node 24 imports frontend/analysis/sheet.ts directly (see test/company-sheet.mjs).
        server = create_api_server(load_workshop(), 0)
        with server:
            thread = threading.Thread(target=server.serve_forever)
            thread.start()
            try:
                base = f"http://127.0.0.1:{server.server_port}/"
                script = Path(__file__).with_name("company-sheet.mjs")
                subprocess.run(["node", str(script), base], check=True, timeout=60)
            finally:
                server.shutdown()
                thread.join()


if __name__ == "__main__":
    unittest.main()
