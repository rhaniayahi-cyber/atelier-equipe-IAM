import csv
import io
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path

from backend.importer import REAL, ImportRejected, load_real, main, missing_report

FILES = ("companies.csv", "indicators.csv", "evidence.csv")


def edited_copy(tmp, filename, key, ident, column, value):
    """Copie le jeu réel et remplace une cellule, repérée par l'identifiant de sa ligne."""
    folder = Path(tmp)
    for name in FILES:
        (folder / name).write_bytes((REAL / name).read_bytes())
    path = folder / filename
    with path.open(encoding="utf-8", newline="") as file:
        reader = csv.DictReader(file)
        columns, rows = reader.fieldnames, list(reader)
    target = next(row for row in rows if row[key] == ident)
    target[column] = value
    with path.open("w", encoding="utf-8", newline="") as file:
        writer = csv.DictWriter(file, fieldnames=columns, lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    return folder


class ImportTests(unittest.TestCase):
    def test_real_dataset_passes(self):
        data = load_real()
        self.assertFalse(data["simulated"])
        self.assertEqual({c["issuerId"] for c in data["companies"]}, {"SU.PA", "PRY.MI", "PWR"})
        for key in ("positions", "scores", "overrides", "scenarios"):
            self.assertEqual(data[key], [])
        indicators = {i["indicatorId"]: i for i in data["indicators"]}
        self.assertEqual(indicators["IND_SU_007"]["value"], "<10%")
        self.assertEqual(indicators["IND_PWR_003"]["value"], 1620.8)
        self.assertIsNone(indicators["IND_SU_002"]["value"])
        self.assertEqual(indicators["IND_SU_002"]["availability"], "missing")
        pages = {e["evidenceId"]: e["page"] for e in data["evidence"]}
        self.assertEqual(pages["EV_SU_001"], 19)
        self.assertIsNone(pages["EV_PWR_001"])
        report = missing_report(data)
        self.assertIn("roic", report)
        pwr_innovation = report.split("PWR –")[1].split("innovation")[1].split("\n")[0]
        missing_part, not_applicable_part = pwr_innovation.split(" | ")
        self.assertNotIn("rd_to_revenue", missing_part)
        self.assertEqual(not_applicable_part, "1 non applicable(s) : rd_to_revenue")
        pry_innovation = report.split("PRY.MI –")[1].split("innovation")[1].split("\n")[0]
        self.assertIn("rd_to_revenue", pry_innovation)
        self.assertNotIn("non applicable", pry_innovation)
        with redirect_stdout(io.StringIO()) as out:
            self.assertEqual(main([]), 0)
        self.assertIn("simulated = false", out.getvalue())

    def test_rejects_invalid_rows(self):
        cases = [
            ("identifiant inconnu", "indicators.csv", "indicator_id", "IND_SU_001", "issuer_id", "UNKNOWN",
             r"indicators\.csv:2 : issuerId « UNKNOWN » inconnu"),
            ("collecte avant publication", "evidence.csv", "evidence_id", "EV_SU_001", "collected_on", "2026-01-01",
             r"evidence\.csv:2 : collecte 2026-01-01 avant publication 2026-03-27"),
            ("preuve d'une autre entreprise", "evidence.csv", "evidence_id", "EV_SU_001", "issuer_id", "PWR",
             r"indicators\.csv:2 : preuve EV_SU_001 d’une autre entreprise \(PWR\)"),
            ("valeur available vide", "indicators.csv", "indicator_id", "IND_SU_003", "value", "",
             r"indicators\.csv:4 : IND_SU_003 est available sans valeur"),
            ("pilier inconnu", "indicators.csv", "indicator_id", "IND_SU_001", "pillar", "governance",
             r"indicators\.csv:2\.pillar : attendu"),
        ]
        for label, filename, key, ident, column, value, message in cases:
            with self.subTest(label), tempfile.TemporaryDirectory() as tmp:
                folder = edited_copy(tmp, filename, key, ident, column, value)
                with self.assertRaisesRegex(ImportRejected, message):
                    load_real(folder)


if __name__ == "__main__":
    unittest.main()
