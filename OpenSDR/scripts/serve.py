#!/usr/bin/env python3
"""Lokaler OpenSDR-Testserver ohne zusaetzliche Python-Pakete."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit
import argparse
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import kiwi_relay

ROOT = Path(__file__).resolve().parents[1]


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".wasm": "application/wasm", ".bin": "application/octet-stream"}

    def do_GET(self):
        if not kiwi_relay.handle(self):
            super().do_GET()

    def end_headers(self):
        # Aenderungen sollen beim Neuladen sofort sichtbar sein.
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        super().end_headers()

    def send_head(self):
        path = unquote(urlsplit(self.path).path)
        target = (ROOT / path.lstrip('/')).resolve()
        if not target.is_relative_to(ROOT) or any(part.startswith('.') or part == 'node_modules' for part in Path(path).parts):
            self.send_error(404)
            return
        return super().send_head()

    def list_directory(self, path):
        self.send_error(404)
        return None


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('port', type=int, nargs='?', default=4173)
    parser.add_argument('--root', type=Path, default=ROOT)
    args = parser.parse_args()
    ROOT = args.root.resolve()
    if not ROOT.is_dir():
        parser.error('Das Webverzeichnis existiert nicht.')
    port = args.port
    try:
        server = ThreadingHTTPServer(('127.0.0.1', port), partial(Handler, directory=str(ROOT)))
    except OSError as error:
        sys.exit(f'OpenSDR konnte Port {port} nicht starten: {error}')
    print(f'OpenSDR: http://127.0.0.1:{port}/ – Beenden mit Ctrl+C', flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
