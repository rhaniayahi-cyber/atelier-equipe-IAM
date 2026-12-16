import contextlib
import io
import json
import tempfile
import threading
import time
import unittest
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest import mock
from urllib.error import URLError
from urllib.parse import parse_qs, urlsplit

from backend import news
from backend.agents import load_journal
from backend.digitallens import load_public
from backend.news import NewsError, load_news, parse_feed, update, validate_news

NOW = datetime(2026, 12, 16, 12, 0, tzinfo=timezone.utc)


def item(title, source, day, link="https://news.example.org/a", hour=9):
    return (f"<item><title>{title} - {source}</title><link>{link}?d={day}</link>"
            f"<pubDate>{day:02d} Dec 2026 {hour:02d}:00:00 GMT</pubDate>"
            f"<description>&lt;a href=\"x\"&gt;Full article text that must never be kept&lt;/a&gt;</description>"
            f"<source url=\"https://{source.lower()}.example\">{source}</source></item>").replace(
        f"<pubDate>{day:02d} Dec", f"<pubDate>Tue, {day:02d} Dec")


def feed(*items):
    return f'<?xml version="1.0"?><rss version="2.0"><channel><title>t</title>{"".join(items)}</channel></rss>'


# Seven headlines, unsorted, one in the future and one without a link: 5 are kept, newest first.
GOOD = feed(item("Order for grid transformers", "Reuters", 10), item("New plant", "Les Echos", 15),
            item("Results day", "Bloomberg", 12), item("Data centres", "FT", 14), item("Old news", "AP", 2),
            item("Capital markets day", "MarketWatch", 13), item("Future", "Nobody", 30),
            "<item><title>No link</title><pubDate>Mon, 14 Dec 2026 09:00:00 GMT</pubDate><source>X</source></item>")
ANSWERS = {name: GOOD for name in news.QUERIES.values()}
HELD = {"SU.PA", "PRY.MI", "SAP.DE"}


@contextlib.contextmanager
def fake_rss(answers=ANSWERS, status=200, delay=0):
    """Local stand-in for the RSS feeds: npm test never reaches the Internet."""
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            time.sleep(delay)
            query = parse_qs(urlsplit(self.path).query).get("q", [""])[0].strip('"')
            body = answers.get(query, "").encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/rss+xml")
            self.end_headers()
            try:
                self.wfile.write(body)
            except OSError:
                pass

        def log_message(self, *args):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        yield f"http://127.0.0.1:{server.server_port}/rss/search"
    finally:
        server.shutdown()
        server.server_close()


class NewsTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.path = Path(self.tmp.name) / "news.json"
        self.agents = Path(self.tmp.name) / "agents"

    def tearDown(self):
        self.tmp.cleanup()

    def test_five_latest_headlines_title_date_source_link_only(self):
        items = parse_feed(GOOD, "SU.PA", NOW)
        self.assertEqual([i["title"] for i in items],
                         ["New plant", "Data centres", "Capital markets day", "Results day", "Order for grid transformers"])
        self.assertEqual(items[0], {"issuerId": "SU.PA", "title": "New plant", "publishedAt": "2026-12-15T09:00:00Z",
                                    "source": "Les Echos", "url": "https://news.example.org/a?d=15", "feed": "rss"})
        self.assertNotIn("Full article text", json.dumps(items))

    def test_update_saves_rss_and_universe_news(self):
        with fake_rss() as base:
            data = update(self.path, base=base, now=NOW, held=HELD)
        self.assertEqual(json.loads(self.path.read_text(encoding="utf-8")), data)
        self.assertEqual(data["retrievedAt"], "2026-12-16T12:00:00Z")
        rss = [i for i in data["items"] if i["feed"] == "rss"]
        self.assertEqual(sorted({i["issuerId"] for i in rss}), ["PRY.MI", "PWR", "SU.PA"])
        self.assertEqual(len(rss), 15)
        universe = [i for i in data["items"] if i["feed"] == "universe"]
        self.assertEqual(sorted(i["issuerId"] for i in universe), sorted(HELD))  # all three are in universe.csv
        sap = next(i for i in universe if i["issuerId"] == "SAP.DE")
        self.assertTrue(sap["url"].startswith("http") and sap["publishedAt"].endswith("Z"))
        # The saved addresses are the official feeds, even when the answers came from the stand-in.
        self.assertTrue(all(s["url"].startswith("https://news.google.com/rss/search?q=%22")
                            for s in data["sources"] if s["feed"] == "rss"))

    def test_a_failed_update_keeps_the_previous_file(self):
        with fake_rss() as base:
            update(self.path, base=base, now=NOW, held=HELD)
        before = self.path.read_bytes()
        cases = {
            "HTTP 500": dict(status=500),
            "timeout": dict(delay=1.5),
            "not XML": dict(answers={**ANSWERS, "Prysmian": "<html>maintenance"}),
            "empty feed": dict(answers={**ANSWERS, "Quanta Services": feed()}),
        }
        for label, options in cases.items():
            with self.subTest(label), fake_rss(**options) as base:
                with self.assertRaises(NewsError):
                    update(self.path, base=base, timeout=0.5, now=NOW, held=HELD)
                self.assertEqual(self.path.read_bytes(), before)
                self.assertFalse(self.path.with_suffix(".tmp").exists())
        with self.assertRaises(NewsError):  # nobody listening: no Internet
            update(self.path, base="http://127.0.0.1:9/rss", timeout=0.5, now=NOW, held=HELD)
        self.assertEqual(self.path.read_bytes(), before)

    def test_command_logs_the_run_and_keeps_the_file_when_offline(self):
        def answer(url, timeout=10):
            return GOOD
        with mock.patch.object(news, "fetch", side_effect=answer), contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(news.main(["--update"], path=self.path, agents=self.agents), 0)
        report = load_journal(self.agents)["reports"][0]
        self.assertEqual((report["agentId"], report["mode"], report["status"]), ("news", "live", "ok"))
        self.assertEqual(report["results"], len(load_news(self.path)["items"]))
        before = self.path.read_bytes()
        stderr = io.StringIO()
        with mock.patch.object(news, "fetch", side_effect=URLError("no network")), contextlib.redirect_stderr(stderr):
            self.assertEqual(news.main(["--update"], path=self.path, agents=self.agents), 1)
        self.assertIn("Le fichier précédent est conservé", stderr.getvalue())
        self.assertEqual(self.path.read_bytes(), before)
        failed = load_journal(self.agents)["reports"][0]
        self.assertEqual((failed["status"], failed["results"]), ("failed", 0))

    def test_validation(self):
        self.assertEqual(load_news(self.path)["items"], [])  # no file: nothing shown, never invented
        with fake_rss() as base:
            data = update(self.path, base=base, now=NOW, held=HELD)
        for change in (
            lambda d: d["items"][0].update(description="Full article text"),
            lambda d: d["items"][0].update(url="javascript:alert(1)"),
            lambda d: d["items"].append(dict(d["items"][0])),  # 6 headlines for one company
            lambda d: d["items"][0].update(publishedAt="15/12/2026"),
        ):
            broken = json.loads(json.dumps(data))
            change(broken)
            with self.assertRaises(ValueError):
                validate_news(broken)

    def test_saved_file_is_valid(self):
        if news.NEWS.exists():
            data = load_news()
            self.assertEqual({i["issuerId"] for i in data["items"] if i["feed"] == "rss"}, set(news.QUERIES))

    def test_site_and_build_never_call_the_feeds(self):
        with mock.patch("urllib.request.urlopen", side_effect=AssertionError("network")), \
                mock.patch.object(news, "urlopen", side_effect=AssertionError("network")):
            self.assertFalse(load_public("digitallens-news.json")["simulated"])


if __name__ == "__main__":
    unittest.main()
