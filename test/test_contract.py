import json
import unittest
from decimal import Decimal
from pathlib import Path
from typing import get_args

from backend.contracts import Pillar, PillarScores, PillarWeights


class ContractTests(unittest.TestCase):
    def test_pillar_keys_and_official_weights(self):
        path = Path(__file__).resolve().parents[1] / "config" / "pillar-weights.json"
        pairs = json.loads(path.read_text(encoding="utf-8"), parse_float=Decimal,
                           parse_int=Decimal, object_pairs_hook=list)
        keys = set(get_args(Pillar))
        self.assertEqual(len(keys), 5)
        self.assertCountEqual([key for key, _ in pairs], keys)
        self.assertEqual(set(PillarWeights.__annotations__), keys)
        self.assertEqual(set(PillarScores.__annotations__), keys)
        weights = [value for _, value in pairs]
        for weight in weights:
            self.assertIsInstance(weight, Decimal)
            self.assertTrue(0 <= weight <= 100)
        self.assertEqual(sum(weights), 100)
