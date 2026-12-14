from pathlib import Path
import tempfile
import unittest

from backend.digitallens import DATA_DIR, MISSING, TABLES, validate_digitallens


class DigitalLensTests(unittest.TestCase):
    def test_shipped_files_cover_starting_issuers(self):
        result = validate_digitallens()
        for filename in TABLES:
            ids = {row["issuer_id"] for row in result["tables"][filename]}
            self.assertEqual(ids, {"SU.PA", "PRY.MI"})
        kinds = {item["issue"] for item in result["issues"]}
        self.assertNotIn("duplicate", kinds)
        self.assertNotIn("unknown_issuer", kinds)
        self.assertFalse([i for i in result["issues"] if i["file"] == "companies.csv"])

    def test_keeps_bounded_value_as_text(self):
        result = validate_digitallens()
        row = next(r for r in result["tables"]["indicators.csv"] if r["indicator"] == "top_customer_share")
        self.assertEqual((row["value"], row["unit"], row["source"]), ("<10%", "upper bound", "URD 2025 p.505"))
        line = result["tables"]["indicators.csv"].index(row) + 2
        self.assertFalse([i for i in result["issues"] if i["file"] == "indicators.csv" and i["line"] == line])

    def test_flags_duplicates_missing_and_unknown(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            for name in TABLES:
                (folder / name).write_text((DATA_DIR / name).read_text(encoding="utf-8"), encoding="utf-8")
            (folder / "indicators.csv").write_text(
                "issuer_id,indicator,value,unit,period,source\n"
                "SU.PA,score,0,pts,2026,test\n"
                "SU.PA,score,0,pts,2026,test\n"
                "PRY.MI,score,,pts,2026,test\n"
                "NOPE.XX,score,1,pts,2026,test\n",
                encoding="utf-8",
            )
            result = validate_digitallens(folder)

        rows = result["tables"]["indicators.csv"]
        self.assertEqual(rows[0]["value"], "0")
        self.assertIsNone(rows[2]["value"])
        issues = [i for i in result["issues"] if i["file"] == "indicators.csv"]
        self.assertEqual(issues, [
            {"file": "indicators.csv", "line": 3, "issuerId": "SU.PA", "column": None,
             "issue": "duplicate", "firstLine": 2},
            {"file": "indicators.csv", "line": 4, "issuerId": "PRY.MI", "column": "value", "issue": MISSING},
            {"file": "indicators.csv", "line": 5, "issuerId": "NOPE.XX", "column": "issuer_id",
             "issue": "unknown_issuer"},
        ])

    def test_rejects_missing_columns(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            for name in TABLES:
                (folder / name).write_text((DATA_DIR / name).read_text(encoding="utf-8"), encoding="utf-8")
            (folder / "evidence.csv").write_text("issuer_id,indicator\nSU.PA,score\n", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "evidence.csv"):
                validate_digitallens(folder)
