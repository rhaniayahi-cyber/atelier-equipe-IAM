import subprocess
import unittest
from pathlib import Path


class BacktestChartsTests(unittest.TestCase):
    def test_charts_on_the_backtest_files(self):
        # Node 24 imports frontend/backtest/charts.ts directly (see test/backtest-charts.mjs).
        script = Path(__file__).with_name("backtest-charts.mjs")
        subprocess.run(["node", str(script)], check=True, timeout=30)


if __name__ == "__main__":
    unittest.main()
