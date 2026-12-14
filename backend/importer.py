"""Importe les CSV réels DigitalLens et les contrôle selon le contrat (règles 1 et 2).

Lancer depuis la racine : python3 -m backend.importer [--output fichier.json]
"""
import argparse
import csv
import json
import re
import sys
from collections import defaultdict
from datetime import date
from pathlib import Path
from typing import get_args

from .contracts import Company, DigitalLensSnapshot, Evidence, Indicator, Pillar
from .digitallens import validate_type
from .workshop import ROOT

REAL = ROOT / "data" / "digitallens" / "real"
PILLARS = get_args(Pillar)
DATE = re.compile(r"\d{4}-\d{2}-\d{2}")


class ImportRejected(ValueError):
    """Erreurs d'import, une par ligne fautive."""

    def __init__(self, errors):
        self.errors = errors
        super().__init__("Import DigitalLens refusé :\n" + "\n".join(f"- {e}" for e in errors))


def camel(key):
    head, *rest = key.split("_")
    return head + "".join(part[:1].upper() + part[1:] for part in rest)


def read_rows(path):
    """Lignes du CSV avec leur numéro dans le fichier (l'en-tête est la ligne 1)."""
    with path.open(encoding="utf-8-sig", newline="") as file:
        reader = csv.DictReader(file, strict=True)
        rows = []
        for row in reader:
            if None in row or None in row.values():
                raise ImportRejected([f"{path.name}:{reader.line_num} : nombre de colonnes incorrect"])
            rows.append((reader.line_num, row))
    return rows


def convert(row, where, errors, kind):
    """snake_case → camelCase, cellule vide → None, puis conversions propres à chaque entité."""
    item = {camel(key): (value.strip() or None) for key, value in row.items()}
    try:
        if kind is Indicator:
            raw = item.get("evidenceIds") or "[]"
            item["evidenceIds"] = json.loads(raw)
            if item.get("value") is not None and item.get("unit") != "text":
                item["value"] = float(item["value"])
        elif kind is Evidence and item.get("page") is not None:
            item["page"] = int(item["page"])
    except (ValueError, json.JSONDecodeError) as error:
        errors.append(f"{where} : conversion impossible ({error})")
        return None
    try:
        validate_type(item, kind, where)
    except ValueError as error:
        errors.append(str(error))
        return None
    return item


def check_date(value, where, field, errors, required):
    if value is None:
        if required:
            errors.append(f"{where} : {field} manquant")
        return None
    try:
        if not DATE.fullmatch(value):
            raise ValueError
        return date.fromisoformat(value)
    except ValueError:
        errors.append(f"{where} : {field} « {value} » n’est pas une date YYYY-MM-DD")
        return None


def load_real(folder=REAL):
    """Lit, convertit et contrôle les trois CSV. Retourne un DigitalLensSnapshot réel."""
    errors = []
    tables = {}
    for name, kind, key in (("companies.csv", Company, "issuerId"),
                            ("indicators.csv", Indicator, "indicatorId"),
                            ("evidence.csv", Evidence, "evidenceId")):
        path = folder / name
        if not path.is_file():
            raise ImportRejected([f"{name} : fichier absent de {folder}"])
        items, lines = {}, {}
        for line, row in read_rows(path):
            where = f"{name}:{line}"
            item = convert(row, where, errors, kind)
            if item is None:
                continue
            ident = item[key]
            if ident in items:
                errors.append(f"{where} : {key} « {ident} » déjà utilisé ligne {lines[ident]}")
                continue
            items[ident], lines[ident] = item, line
        tables[name] = (items, lines)

    companies, _ = tables["companies.csv"]
    indicators, ind_lines = tables["indicators.csv"]
    evidence, ev_lines = tables["evidence.csv"]

    # Règle 1 : chaque issuerId renvoie à une entreprise.
    for name, (items, lines) in (("indicators.csv", tables["indicators.csv"]),
                                 ("evidence.csv", tables["evidence.csv"])):
        for ident, item in items.items():
            if item["issuerId"] not in companies:
                errors.append(f"{name}:{lines[ident]} : issuerId « {item['issuerId']} » inconnu dans companies.csv")

    # Règle 2 : disponibilité et valeur, liens entre observations et preuves.
    for ident, item in indicators.items():
        where = f"indicators.csv:{ind_lines[ident]}"
        if item["availability"] == "available" and item["value"] is None:
            errors.append(f"{where} : {ident} est available sans valeur")
        if item["availability"] != "available" and item["value"] is not None:
            errors.append(f"{where} : {ident} est {item['availability']} mais porte une valeur")
        for ref in item["evidenceIds"]:
            proof = evidence.get(ref)
            if proof is None:
                errors.append(f"{where} : preuve « {ref} » absente de evidence.csv")
                continue
            if proof["issuerId"] != item["issuerId"]:
                errors.append(f"{where} : preuve {ref} d’une autre entreprise ({proof['issuerId']})")
            if proof["pillar"] != item["pillar"]:
                errors.append(f"{where} : preuve {ref} d’un autre pilier ({proof['pillar']})")
            if proof["indicatorId"] != ident:
                errors.append(f"{where} : preuve {ref} vise « {proof['indicatorId']} », pas {ident}")

    for ident, proof in evidence.items():
        where = f"evidence.csv:{ev_lines[ident]}"
        target = proof["indicatorId"]
        if target is not None:
            indicator = indicators.get(target)
            if indicator is None:
                errors.append(f"{where} : indicatorId « {target} » absent de indicators.csv")
            elif ident not in indicator["evidenceIds"]:
                errors.append(f"{where} : {target} ne cite pas {ident} dans evidence_ids")
        published = check_date(proof["publishedOn"], where, "published_on", errors, required=False)
        collected = check_date(proof["collectedOn"], where, "collected_on", errors, required=True)
        if published and collected and collected < published:
            errors.append(f"{where} : collecte {collected} avant publication {published}")

    if errors:
        raise ImportRejected(errors)

    snapshot = {
        "simulated": False,
        "companies": list(companies.values()),
        "positions": [],
        "indicators": list(indicators.values()),
        "evidence": list(evidence.values()),
        "scores": [],
        "overrides": [],
        "scenarios": [],
    }
    validate_type(snapshot, DigitalLensSnapshot, "DigitalLensSnapshot")
    return snapshot


def missing_report(snapshot):
    """Observations sans valeur, par entreprise et par pilier, y compris les piliers sans observation.

    Les observations notApplicable sont listées à part : elles ne sont pas des manques.
    """
    counts = defaultdict(lambda: {"total": 0, "missing": [], "notApplicable": []})
    for item in snapshot["indicators"]:
        cell = counts[(item["issuerId"], item["pillar"])]
        cell["total"] += 1
        if item["availability"] != "available":
            cell[item["availability"]].append(item["metric"])
    lines = []
    for company in snapshot["companies"]:
        issuer = company["issuerId"]
        lines.append(f"{issuer} – {company['name']}")
        for pillar in PILLARS:
            cell = counts.get((issuer, pillar))
            if cell is None:
                lines.append(f"  {pillar:<18} aucune observation")
                continue
            missing = cell["missing"]
            detail = ", ".join(missing) if missing else "—"
            line = f"  {pillar:<18} {len(missing)} manquante(s) sur {cell['total']} : {detail}"
            if cell["notApplicable"]:
                line += f" | {len(cell['notApplicable'])} non applicable(s) : {', '.join(cell['notApplicable'])}"
            lines.append(line)
    return "\n".join(lines)


def main(argv=None):
    parser = argparse.ArgumentParser(description="Import des données réelles DigitalLens")
    parser.add_argument("--folder", type=Path, default=REAL, help="dossier des trois CSV")
    parser.add_argument("--output", type=Path, help="écrire le DigitalLensSnapshot en JSON")
    args = parser.parse_args(argv)
    try:
        snapshot = load_real(args.folder)
    except ImportRejected as error:
        print(error, file=sys.stderr)
        return 1
    print(f"Import réussi : {len(snapshot['companies'])} entreprises, {len(snapshot['indicators'])} observations, "
          f"{len(snapshot['evidence'])} preuves, simulated = false.\n")
    print("Données manquantes par entreprise et par pilier")
    print(missing_report(snapshot))
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(snapshot, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"\nSnapshot écrit dans {args.output}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
