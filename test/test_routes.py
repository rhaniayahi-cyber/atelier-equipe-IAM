import subprocess
import unittest
from pathlib import Path


class RoutesTest(unittest.TestCase):
    def test_addresses_menu_and_domain_styles(self):
        # Node 24 imports frontend/routes.ts directly (see test/routes.mjs).
        script = Path(__file__).with_name("routes.mjs")
        subprocess.run(["node", str(script)], check=True, timeout=30)


if __name__ == "__main__":
    unittest.main()
