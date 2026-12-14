from .workshop import DATA_DIR as RESEARCH_DIR, ROOT, read_table

DATA_DIR = ROOT / "data" / "digitallens"
TABLES = {
    "companies.csv": ("issuer_id", "name", "isin", "sector", "country"),
    "indicators.csv": ("issuer_id", "indicator", "value", "unit", "period", "source"),
    "evidence.csv": ("issuer_id", "indicator", "excerpt", "page", "source_url", "published_at"),
}
MISSING = "missing"


def clean(row, columns):
    """Une cellule vide devient None (« missing »), jamais 0."""
    return {column: (row[column] or "").strip() or None for column in columns}


def validate_digitallens(folder=DATA_DIR, universe=RESEARCH_DIR / "universe.csv"):
    known = {row["issuer_id"].strip() for row in read_table(universe, ("issuer_id",))}
    tables = {}
    issues = []
    for filename, columns in TABLES.items():
        rows = [clean(row, columns) for row in read_table(folder / filename, columns)]
        tables[filename] = rows
        seen = {}
        for line, row in enumerate(rows, start=2):
            key = tuple(row.values())
            if key in seen:
                issues.append({"file": filename, "line": line, "issuerId": row["issuer_id"],
                               "column": None, "issue": "duplicate", "firstLine": seen[key]})
            else:
                seen[key] = line
            for column, value in row.items():
                if value is None:
                    issues.append({"file": filename, "line": line, "issuerId": row["issuer_id"],
                                   "column": column, "issue": MISSING})
            if row["issuer_id"] and row["issuer_id"] not in known:
                issues.append({"file": filename, "line": line, "issuerId": row["issuer_id"],
                               "column": "issuer_id", "issue": "unknown_issuer"})
    return {"tables": tables, "issues": issues}


def main():
    for item in validate_digitallens()["issues"]:
        where = f"{item['file']}:{item['line']}"
        detail = item["column"] or f"identique à la ligne {item['firstLine']}"
        print(f"{where}\t{item['issuerId'] or '-'}\t{item['issue']}\t{detail}")


if __name__ == "__main__":
    main()
