"""Résultats validés du backtest, publiés en lecture seule pour la page Backtest.

Les CSV de data/backtest/ sont servis et exportés tels quels, octet pour octet.
Aucun calcul DigitalLens ne les lit, et aucun score DigitalLens ne les modifie.
Liste explicite : aucun autre fichier du dossier n'est publié (pas de découverte de fichiers).
"""
from .workshop import ROOT, OUTPUT

BACKTEST = ROOT / "data/backtest"
NAMES = (
    "nav_monthly.csv",
    "key_metrics.csv",
    "period_returns.csv",
    "calendar_returns.csv",
    "drawdown_monthly.csv",
    "hedge_monthly.csv",
    "pocket_weights_2026-11.csv",
    "country_weights_2026-11.csv",
    "positions_2026-11.csv",
    "stress_tests.csv",
    "stress_hypothetical.csv",
)
# Adresse publique (sous api/) → fichier source.
FILES = {"backtest/" + name: BACKTEST / name for name in NAMES}


def load_backtest(name):
    """Contenu brut du fichier, après un contrôle minimal : UTF-8, un en-tête et au moins une ligne."""
    try:
        data = FILES[name].read_bytes()
        lines = data.decode("utf-8").splitlines()
        if len(lines) < 2 or not lines[0].strip():
            raise ValueError("en-tête ou lignes manquants")
        return data
    except (KeyError, OSError, UnicodeDecodeError, ValueError) as exc:
        raise ValueError(f"Backtest : lecture de {name} impossible ({exc})") from exc


def export_backtest(folder=OUTPUT.parent):
    """Copie les fichiers autorisés dans dist/api/backtest/ pour GitHub Pages."""
    contents = {name: load_backtest(name) for name in FILES}
    for name, data in contents.items():
        path = folder / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
