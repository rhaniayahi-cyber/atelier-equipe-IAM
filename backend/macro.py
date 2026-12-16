"""Agent Macro : taux de la BCE pour DigitalLens (docs/ai-and-return.md).

Mise à jour, lancée à la main avec Internet : python3 -m backend.macro --update
Le programme interroge le portail de données de la BCE (ECB Data Portal, sans clé), vérifie chaque réponse
et enregistre data/digitallens/macro/ecb-rates.json avec la source, l'adresse et la date de chaque taux.
Le site, en local comme publié, lit seulement ce fichier : ni le build ni les tests n'appellent Internet.

Sans réponse valide (pas d'Internet, délai dépassé, erreur HTTP, CSV inattendu, taux absurde), le fichier
précédent est conservé tel quel : on écrit d'abord un fichier temporaire, renommé seulement si tout est valide.
"""
import argparse
import csv
import io
import json
import os
import sys
from datetime import date, datetime, timezone
from urllib.error import URLError
from urllib.request import Request, urlopen

from .contracts import MacroSnapshot
from .digitallens import check, validate_type
from .workshop import ROOT

MACRO = ROOT / "data/digitallens/macro/ecb-rates.json"
BASE = "https://data-api.ecb.europa.eu/service/data/"
SOURCE = "ECB Data Portal (European Central Bank)"
ESTR = "EST.B.EU000A2X2A25.WT"
DFR = "FM.D.U2.EUR.4F.KR.DFR.LEV"
# Clé complète → nom affiché. L'€STR sert de taux sans risque ; la facilité de dépôt est affichée à côté.
SERIES = {
    ESTR: "Euro short-term rate (€STR)",
    DFR: "ECB deposit facility rate",
}
TIMEOUT = 10  # secondes
LIMITS = (-2, 20)  # % par an : en dehors, la réponse est jugée absurde


class MacroError(Exception):
    """Mise à jour impossible : le fichier enregistré n'a pas été modifié."""


def series_url(key, base=BASE):
    flow, rest = key.split(".", 1)
    return f"{base}{flow}/{rest}?lastNObservations=1&format=csvdata"


def parse_rate(text, key, today=None):
    """Une observation du CSV de la BCE → MacroRate, après contrôle de la clé, de la date et de la valeur."""
    rows = list(csv.DictReader(io.StringIO(text)))
    check(len(rows) == 1, f"{key} : une observation attendue, reçu {len(rows)}")
    row = rows[0]
    check(row.get("KEY") == key, f"{key} : clé de série inattendue {row.get('KEY')!r}")
    try:
        value = float(row["OBS_VALUE"])
        observed = date.fromisoformat(row["TIME_PERIOD"])
    except (KeyError, TypeError, ValueError) as exc:
        raise ValueError(f"{key} : valeur ou date illisible") from exc
    check(LIMITS[0] <= value <= LIMITS[1], f"{key} : taux absurde {value} %")
    check(observed <= (today or date.today()), f"{key} : date dans le futur {observed}")
    return {"seriesKey": key, "name": SERIES[key], "valuePct": value,
            "observedOn": observed.isoformat(), "url": series_url(key)}


def fetch(key, base=BASE, timeout=TIMEOUT):
    request = Request(series_url(key, base), headers={"Accept": "text/csv", "User-Agent": "DigitalLens/1.0"})
    with urlopen(request, timeout=timeout) as response:
        return response.read().decode("utf-8")


def validate_macro(data):
    validate_type(data, MacroSnapshot, "Taux BCE")
    keys = [rate["seriesKey"] for rate in data["rates"]]
    check(len(keys) == len(set(keys)) and set(keys) <= set(SERIES), f"Taux BCE : séries inattendues {keys}")
    check(data["riskFreeSeries"] == ESTR and data["simulated"] is False, "Taux BCE : taux sans risque ou origine")
    check(not keys or (data["retrievedAt"] is not None and ESTR in keys), "Taux BCE : €STR ou date de collecte absent")
    for rate in data["rates"]:
        check(LIMITS[0] <= rate["valuePct"] <= LIMITS[1], f"Taux BCE : taux absurde {rate['seriesKey']}")
        date.fromisoformat(rate["observedOn"])
    return data


def unavailable():
    """Aucun fichier enregistré : le site affiche « ECB rate unavailable », le rendement attendu reste null."""
    return {"source": SOURCE, "retrievedAt": None, "riskFreeSeries": ESTR, "rates": [], "simulated": False}


def load_macro(path=MACRO):
    if not path.exists():
        return unavailable()
    return validate_macro(json.loads(path.read_text(encoding="utf-8")))


def update(path=MACRO, base=BASE, timeout=TIMEOUT, now=None):
    """Télécharge les deux taux et remplace le fichier seulement si tout est valide."""
    now = now or datetime.now(timezone.utc)
    try:
        rates = [parse_rate(fetch(key, base, timeout), key, now.date()) for key in SERIES]
        data = validate_macro({"source": SOURCE, "retrievedAt": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
                               "riskFreeSeries": ESTR, "rates": rates, "simulated": False})
    except (URLError, TimeoutError, OSError, ValueError, UnicodeDecodeError) as exc:
        raise MacroError(str(getattr(exc, "reason", exc))) from exc
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(temporary, path)
    return data


def report(status, results, label, message):
    """Rapport pour le journal des agents (backend/agents.py) ; il ne change pas les taux enregistrés."""
    from .agents import now_utc

    return {"agentId": "macro", "name": "Macro agent", "mode": "live", "ranAt": now_utc(), "status": status,
            "sources": [SOURCE, *(series_url(key) for key in SERIES)], "results": results, "resultLabel": label,
            "feeds": ["Expected return (risk-free rate)", "ECB rate banner (Dashboard)"], "message": message}


def main(argv=None, agents=None):
    from .agents import AGENTS, record_run

    agents = agents or AGENTS
    parser = argparse.ArgumentParser(description="Agent Macro : taux de la BCE")
    parser.add_argument("--update", action="store_true", help="télécharger les taux (Internet nécessaire)")
    args = parser.parse_args(argv)
    if not args.update:
        data = load_macro(MACRO)
        print(json.dumps(data, ensure_ascii=False, indent=2))
        return 0
    try:
        data = update(MACRO)
    except MacroError as exc:
        kept = load_macro(MACRO)
        when = kept["retrievedAt"] or "aucun fichier"
        message = f"Taux BCE non mis à jour : {exc}. Le fichier précédent est conservé ({when})."
        record_run(report("failed", 0, "No update", message), agents)
        print(message, file=sys.stderr)
        return 1
    label = " · ".join(f"{rate['name']} {rate['valuePct']}% ({rate['observedOn']})" for rate in data["rates"])
    record_run(report("ok", len(data["rates"]), label, "Saved with source and date; the site reads the saved file."), agents)
    for rate in data["rates"]:
        print(f"{rate['name']} : {rate['valuePct']} % au {rate['observedOn']}")
    print(f"Enregistré dans {MACRO.relative_to(ROOT) if MACRO.is_relative_to(ROOT) else MACRO} (source : {SOURCE}).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
