"""Agent News : dernières annonces des entreprises du portefeuille (docs/agents.md).

Mise à jour, lancée à la main avec Internet : python3 -m backend.news --update
(a) Schneider, Prysmian et Quanta Services (collectées par l'analyste) : flux RSS public de Google News,
    recherche sur le nom exact de l'entreprise, 5 dernières annonces ;
(b) entreprises du portefeuille présentes dans data/research/universe.csv : la dernière actualité déjà
    présente dans ce fichier (Financial Modeling Prep), avec cette source.
Seuls le titre, la date, la source et le lien sont gardés, jamais le texte des articles.
Le résultat est enregistré dans data/digitallens/news/news.json ; le site lit seulement ce fichier.

Sans réponse valide d'un flux (pas d'Internet, délai dépassé, XML inattendu, flux vide), le fichier
précédent est conservé tel quel et le programme sort avec un message clair (code 1).
"""
import argparse
import json
import os
import sys
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from urllib.error import URLError
from urllib.parse import quote
from urllib.request import Request, urlopen

from .agents import AGENTS, now_utc, record_run
from .contracts import NewsSnapshot
from .digitallens import check, validate_type
from .workshop import DATA_DIR, ROOT

NEWS = ROOT / "data/digitallens/news/news.json"
FEED = "https://news.google.com/rss/search"
FEED_NAME = "Google News RSS (public search feed)"
UNIVERSE = DATA_DIR / "universe.csv"
UNIVERSE_NAME = "data/research/universe.csv (Financial Modeling Prep, latest news)"
# Entreprises collectées par l'analyste → nom exact recherché.
QUERIES = {"SU.PA": "Schneider Electric", "PRY.MI": "Prysmian", "PWR": "Quanta Services"}
LIMIT = 5
TIMEOUT = 10  # secondes
MAX_TITLE = 300


class NewsError(Exception):
    """Mise à jour impossible : le fichier enregistré n'a pas été modifié."""


def feed_url(name, base=FEED):
    return f"{base}?q={quote(chr(34) + name + chr(34))}&hl=en-US&gl=US&ceid=US:en"


def iso(moment):
    return moment.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def web_link(url):
    return isinstance(url, str) and url.startswith(("https://", "http://"))


def parse_feed(text, issuer, now):
    """Les 5 annonces les plus récentes d'un flux RSS : titre, date, source et lien seulement."""
    try:
        channel = ET.fromstring(text).find("channel")
    except ET.ParseError as exc:
        raise ValueError(f"{issuer} : flux RSS illisible") from exc
    check(channel is not None, f"{issuer} : flux RSS sans <channel>")
    items = []
    for node in channel.findall("item"):
        title, link = (node.findtext("title") or "").strip(), (node.findtext("link") or "").strip()
        source = (node.findtext("source") or "").strip()
        try:
            published = parsedate_to_datetime(node.findtext("pubDate") or "")
        except (TypeError, ValueError):
            continue
        if not (title and source and web_link(link)) or published.tzinfo is None:
            continue
        if published > now + timedelta(days=1):
            continue  # date dans le futur : annonce ignorée
        # Google News ajoute « - Source » au titre : la source a déjà sa propre colonne.
        if title.endswith(f" - {source}"):
            title = title[: -len(source) - 3].rstrip()
        items.append({"issuerId": issuer, "title": title[:MAX_TITLE], "publishedAt": iso(published),
                      "source": source, "url": link, "feed": "rss"})
    check(items, f"{issuer} : aucune annonce lisible dans le flux")
    items.sort(key=lambda item: item["publishedAt"], reverse=True)
    return items[:LIMIT]


def fetch(url, timeout=TIMEOUT):
    request = Request(url, headers={"Accept": "application/rss+xml, application/xml", "User-Agent": "DigitalLens/1.0"})
    with urlopen(request, timeout=timeout) as response:
        return response.read().decode("utf-8")


def portfolio_ids():
    """Identifiants des entreprises du portefeuille (mêmes règles que backend/portfolio.py), sans le snapshot."""
    from .importer import load_real
    from .portfolio import POSITIONS, issuer_ids, read_csv, read_exceptions

    positions = read_csv(POSITIONS)
    universe = {row["issuer_id"]: row for row in read_csv(UNIVERSE)}
    rated = {item["issuerId"]: item for item in load_real()["companies"]}
    return set(issuer_ids(positions, universe, read_exceptions(positions, universe, rated)).values())


def universe_news(held):
    """Dernière actualité de universe.csv pour chaque entreprise du portefeuille qui y figure."""
    from .portfolio import read_csv

    items = []
    for row in read_csv(UNIVERSE):
        title, url = row["news.latest.title"].strip(), row["news.latest.url"].strip()
        if row["issuer_id"] not in held or not title or not web_link(url):
            continue
        published = datetime.fromisoformat(row["news.latest.publishedAt"].replace("Z", "+00:00"))
        items.append({"issuerId": row["issuer_id"], "title": title[:MAX_TITLE], "publishedAt": iso(published),
                      "source": row["news.latest.publisher"].strip() or "Financial Modeling Prep",
                      "url": url, "feed": "universe"})
    return items


def validate_news(data):
    validate_type(data, NewsSnapshot, "Actualités")
    check(data["simulated"] is False, "Actualités : données réelles attendues")
    check(not data["items"] or data["retrievedAt"] is not None, "Actualités : date de récupération absente")
    for item in data["items"]:
        check(item["title"].strip() and len(item["title"]) <= MAX_TITLE and item["source"].strip()
              and web_link(item["url"]), f"Actualité invalide : {item['issuerId']} {item['title'][:40]!r}")
        datetime.strptime(item["publishedAt"], "%Y-%m-%dT%H:%M:%SZ")
    rss = [item for item in data["items"] if item["feed"] == "rss"]
    for issuer in {item["issuerId"] for item in rss}:
        check(sum(item["issuerId"] == issuer for item in rss) <= LIMIT, f"Actualités : plus de {LIMIT} annonces pour {issuer}")
    return data


def unavailable():
    return {"retrievedAt": None, "sources": [], "items": [], "simulated": False}


def load_news(path=NEWS):
    if not path.exists():
        return unavailable()
    return validate_news(json.loads(path.read_text(encoding="utf-8")))


def update(path=NEWS, base=FEED, timeout=TIMEOUT, now=None, held=None):
    """Lit les 3 flux et universe.csv ; remplace le fichier seulement si tout est valide."""
    now = now or datetime.now(timezone.utc)
    try:
        rss = [item for issuer, name in QUERIES.items()
               for item in parse_feed(fetch(feed_url(name, base), timeout), issuer, now)]
        data = validate_news({
            "retrievedAt": iso(now),
            "sources": [{"feed": "rss", "name": FEED_NAME, "url": feed_url(name)} for name in QUERIES.values()]
                       + [{"feed": "universe", "name": UNIVERSE_NAME, "url": "data/research/universe.csv"}],
            "items": rss + universe_news(held if held is not None else portfolio_ids()),
            "simulated": False,
        })
    except (URLError, TimeoutError, OSError, ValueError, UnicodeDecodeError) as exc:
        raise NewsError(str(getattr(exc, "reason", exc))) from exc
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(temporary, path)
    return data


def report(status, results, label, message):
    return {"agentId": "news", "name": "News agent", "mode": "live", "ranAt": now_utc(), "status": status,
            "sources": [FEED_NAME, UNIVERSE_NAME], "results": results, "resultLabel": label,
            "feeds": ["News monitoring (Dashboard, company sheet)"], "message": message}


def main(argv=None, path=None, agents=None):
    parser = argparse.ArgumentParser(description="Agent News : dernières annonces des entreprises")
    parser.add_argument("--update", action="store_true", help="lire les flux RSS (Internet nécessaire)")
    args = parser.parse_args(argv)
    path, agents = path or NEWS, agents or AGENTS
    if not args.update:
        print(json.dumps(load_news(path), ensure_ascii=False, indent=2))
        return 0
    try:
        data = update(path)
    except NewsError as exc:
        kept = load_news(path)["retrievedAt"] or "aucun fichier"
        message = f"Actualités non mises à jour : {exc}. Le fichier précédent est conservé ({kept})."
        record_run(report("failed", 0, "No update", message), agents)
        print(message, file=sys.stderr)
        return 1
    rss = [item for item in data["items"] if item["feed"] == "rss"]
    universe = len(data["items"]) - len(rss)
    label = f"{len(rss)} RSS headlines for {len(QUERIES)} companies · {universe} from universe.csv"
    record_run(report("ok", len(data["items"]), label, "Titles, dates, sources and links only, never article text."), agents)
    for item in rss:
        print(f"{item['issuerId']:7} {item['publishedAt'][:10]}  {item['title']} ({item['source']})")
    print(f"{universe} actualités reprises de universe.csv. Enregistré dans {path.relative_to(ROOT) if path.is_relative_to(ROOT) else path}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
