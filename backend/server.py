from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

from . import backtest
from .digitallens import FILES, load_public
from .workshop import encode_snapshot

ROUTE = "/api/workshop.json"
JSON = "application/json; charset=utf-8"
CSV = "text/csv; charset=utf-8"


def create_api_server(snapshot, port):
    responses = {ROUTE: (200, encode_snapshot(snapshot))}
    for name in FILES:
        try:
            responses["/api/" + name] = (200, encode_snapshot(load_public(name)))
        except ValueError as exc:
            print(exc, flush=True)
            responses["/api/" + name] = (500, encode_snapshot({"error": f"Données invalides : {name}"}))
    # Backtest results: read-only CSV, served byte for byte (backend/backtest.py).
    for name in backtest.FILES:
        try:
            responses["/api/" + name] = (200, backtest.load_backtest(name), CSV)
        except ValueError as exc:
            print(exc, flush=True)
            responses["/api/" + name] = (500, encode_snapshot({"error": f"Données invalides : {name}"}))

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            self.serve_snapshot()

        def do_HEAD(self):
            self.serve_snapshot()

        def do_POST(self):
            self.serve_snapshot()

        do_PUT = do_PATCH = do_DELETE = do_OPTIONS = do_POST

        def serve_snapshot(self):
            path = urlsplit(self.path).path
            if path not in responses:
                self.reply(404, b'{"error":"Ressource introuvable"}')
            elif self.command in ("GET", "HEAD"):
                self.reply(*responses[path])
            else:
                self.reply(405, b"", allow="GET, HEAD")

        def reply(self, status, body, content_type=JSON, allow=None):
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            if allow:
                self.send_header("Allow", allow)
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(body)

    return ThreadingHTTPServer(("127.0.0.1", port), Handler)
