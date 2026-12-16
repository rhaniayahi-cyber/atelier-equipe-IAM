"""Facteur IA simulé pour les 178 entreprises du portefeuille IAM (docs/ai-and-return.md, version 1).

Le facteur IA est le bêta des rendements hebdomadaires d'une entreprise sur un panier équipondéré de
Big Tech (NVDA, MSFT, GOOGL, AMZN, META). Le dépôt ne contient aucune série de cours : ni pour nos
positions, ni pour ce panier (universe.csv donne seulement deux rendements, à 1 mois et à 1 an).
Les bêtas sont donc SIMULÉS, autorisé par l'enseignant, et marqués : source_type = simulated et
justification « [simulated] ». Les trois entreprises réelles ont aussi un facteur simulé.

- Tirage déterministe (graine tirée de l'identifiant, avec un préfixe propre à ce fichier).
- Plage selon la poche de la plus grosse position : Core (technologie) 0,8 à 1,6 ; Satellite (réseaux)
  0,2 à 0,9 ; Startup 1,5 à 2,2.
- Tirage indépendant du score IA : le tableau « score IA vs facteur IA » n'est pas décidé d'avance.

Lancer depuis la racine : python3 -m backend.simulate_ai_factor
"""
import csv
import hashlib
import random

from .importer import load_real
from .portfolio import POCKETS, POSITIONS, SIMULATED, UNIVERSE, issuer_ids, read_csv, read_exceptions

OUTPUT = SIMULATED / "ai-factor.csv"
BASKET = "NVDA, MSFT, GOOGL, AMZN, META (equal-weighted)"
RANGES = {"core": (0.8, 1.6), "satellite": (0.2, 0.9), "startup": (1.5, 2.2)}
COLUMNS = ["issuer_id", "ai_factor", "basket", "method", "source_type", "justification"]


def rng_for(issuer):
    seed = int(hashlib.sha256(f"ai-factor:{issuer}".encode("utf-8")).hexdigest()[:16], 16)
    return random.Random(seed)


def build():
    """Une ligne par entreprise du portefeuille, dans l'ordre des positions (plus gros poids d'abord)."""
    positions = read_csv(POSITIONS)
    universe = {row["issuer_id"]: row for row in read_csv(UNIVERSE)}
    rated = {item["issuerId"]: item for item in load_real()["companies"]}
    ids = issuer_ids(positions, universe, read_exceptions(positions, universe, rated))
    pockets = {}
    for row in sorted(positions, key=lambda r: -float(r["weight"])):
        pockets.setdefault(ids[row["isin"]], POCKETS[row["pocket"]])
    rows = []
    for issuer, pocket in pockets.items():
        low, high = RANGES[pocket]
        factor = round(rng_for(issuer).uniform(low, high), 2)
        rows.append({
            "issuer_id": issuer,
            "ai_factor": f"{factor:.2f}",
            "basket": BASKET,
            "method": "simulated beta, no price series in the repository",
            "source_type": "simulated",
            "justification": f"[simulated] Beta to the Big Tech basket drawn for a {pocket} holding "
                             f"(range {low}-{high}); not estimated from prices.",
        })
    return rows


def main():
    rows = build()
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    with OUTPUT.open("w", encoding="utf-8", newline="") as file:
        writer = csv.DictWriter(file, fieldnames=COLUMNS, lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    print(f"{len(rows)} facteurs IA simulés dans {OUTPUT}")


if __name__ == "__main__":
    main()
