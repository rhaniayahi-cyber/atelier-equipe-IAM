import subprocess
import unittest
from pathlib import Path


class MotionTest(unittest.TestCase):
    def test_count_up_formatting(self):
        script = Path(__file__).with_name("motion.mjs")
        subprocess.run(["node", str(script)], check=True, timeout=30)


if __name__ == "__main__":
    unittest.main()
