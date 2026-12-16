"""Journal des agents DigitalLens (docs/agents.md).

Chaque agent, quand il tourne en ligne de commande, enregistre un petit rapport dans
data/digitallens/agents/<agent>.json : nom, mode (« live » ou « simulation »), date et heure,
statut, sources, nombre de résultats et ce qu'ils alimentent. Le rapport ne change jamais les
résultats de l'agent ; une exécution qui échoue est aussi enregistrée (status « failed »).
Le site lit ces rapports (api/digitallens-agents.json) pour la page « AI Agents ».
"""
import json
import os
from datetime import datetime, timezone

from .contracts import AgentJournal, AgentReport
from .digitallens import check, validate_type
from .workshop import ROOT

AGENTS = ROOT / "data/digitallens/agents"
ORDER = ("macro", "ai", "news")


def now_utc():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def validate_report(report):
    validate_type(report, AgentReport, f"Rapport d'agent {report.get('agentId') if isinstance(report, dict) else ''}")
    check(report["results"] >= 0 and report["name"].strip() and report["feeds"],
          f"Rapport d'agent {report['agentId']} : nom, résultats ou usages invalides")
    check(report["status"] == "ok" or report["results"] == 0,
          f"Rapport d'agent {report['agentId']} : une exécution en échec n'a pas de résultat")
    datetime.strptime(report["ranAt"], "%Y-%m-%dT%H:%M:%SZ")
    return report


def record_run(report, folder=AGENTS):
    """Écrit le rapport (fichier temporaire, puis renommage) et le renvoie."""
    validate_report(report)
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"{report['agentId']}.json"
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(temporary, path)
    return report


def load_journal(folder=AGENTS):
    """Derniers rapports connus, dans l'ordre Macro, AI, News ; un agent jamais lancé est absent."""
    reports = []
    for agent in ORDER:
        path = folder / f"{agent}.json"
        if path.exists():
            report = validate_report(json.loads(path.read_text(encoding="utf-8")))
            check(report["agentId"] == agent, f"{path.name} : agentId inattendu")
            reports.append(report)
    journal = {"reports": reports}
    validate_type(journal, AgentJournal, "Journal des agents")
    return journal
