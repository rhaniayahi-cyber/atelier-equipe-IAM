import json
import subprocess
import tempfile
import threading
import unittest
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from backend.digitallens import FILES, export_demo, load_public, validate_demo
from backend.server import create_api_server
from backend.workshop import load_workshop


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


class AccessTests(unittest.TestCase):
    def test_api_and_static_subpath(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp) / "atelier" / "api"
            export_demo(folder)
            self.assertEqual({p.name for p in folder.iterdir()},
                             {"digitallens.json", "digitallens-override.json", "pillar-weights.json",
                              "digitallens-portfolio.json", "digitallens-macro.json", "digitallens-ai.json",
                              "digitallens-news.json", "digitallens-agents.json"})
            with serve(create_api_server(load_workshop(), 0)) as base:
                for name in FILES:
                    url = base + "api/" + name
                    with urlopen(url, timeout=5) as response:
                        self.assertEqual(response.read(), (folder / name).read_bytes())
                    with self.assertRaises(HTTPError) as error:
                        urlopen(Request(url, method="POST"), timeout=5)
                    self.assertEqual(error.exception.code, 405)
                self.check_client(base)
            handler = partial(SimpleHTTPRequestHandler, directory=tmp)
            with serve(ThreadingHTTPServer(("127.0.0.1", 0), handler)) as base:
                self.check_client(base + "atelier/")

    def check_client(self, base):
        script = Path(__file__).with_name("data-access.mjs")
        subprocess.run(["node", str(script), base], check=True, timeout=30)

    def test_invalid_data(self):
        for change in (
            lambda d: d["companies"][0].pop("name"),
            lambda d: d.update(simulated=False),
            lambda d: d["scores"][0]["pillars"]["innovation"].update(initialStars=0),
            lambda d: d["scores"][3].update(globalScore=0),
            lambda d: d["evidence"][0].update(issuerId="DEMO_B"),
            lambda d: d["scores"].append(d["scores"][0]),
        ):
            data = load_public("digitallens.json")
            change(data)
            with self.assertRaises(ValueError):
                validate_demo(data, False)

    def test_missing_demo_does_not_break_workshop(self):
        with tempfile.TemporaryDirectory() as tmp, patch.dict(
                FILES, {"digitallens.json": Path(tmp) / "absent.json"}):
            with self.assertRaisesRegex(ValueError, "digitallens.json"):
                export_demo(Path(tmp))
            with serve(create_api_server(load_workshop(), 0)) as base:
                with self.assertRaises(HTTPError) as error:
                    urlopen(base + "api/digitallens.json", timeout=5)
                self.assertEqual(error.exception.code, 500)
                with urlopen(base + "api/workshop.json", timeout=5) as response:
                    self.assertEqual(len(json.load(response)["issuers"]), 209)
