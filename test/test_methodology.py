import json
import subprocess
import threading
import unittest
from pathlib import Path

from backend import scoring
from backend.server import create_api_server
from backend.workshop import load_workshop


class MethodologyPageTests(unittest.TestCase):
    def test_sensitivity_and_scales(self):
        # Node 24 imports frontend/methodology/ directly (see test/methodology.mjs).
        engine = {name: getattr(scoring, name) for name in (
            "EXPOSURE_BOUNDS", "MARGIN_BOUNDS", "DEBT_BOUNDS", "RD_THRESHOLD", "MIN_ANSWERS", "CHECKLISTS")}
        server = create_api_server(load_workshop(), 0)
        with server:
            thread = threading.Thread(target=server.serve_forever)
            thread.start()
            try:
                base = f"http://127.0.0.1:{server.server_port}/"
                script = Path(__file__).with_name("methodology.mjs")
                subprocess.run(["node", str(script), base, json.dumps(engine)], check=True, timeout=60)
            finally:
                server.shutdown()
                thread.join()


if __name__ == "__main__":
    unittest.main()
