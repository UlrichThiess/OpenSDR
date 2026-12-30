#!/usr/bin/env python3
"""Lokaler OpenSDR-Testserver ohne zusaetzliche Python-Pakete."""
from datetime import datetime, timedelta, timezone
from functools import lru_cache, partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit
from urllib.request import urlopen
import argparse
import re
import sys

ROOT = Path(__file__).resolve().parents[1]


def ipe_url(path, now):
    # Nur IPE05-Karten der aktuellen Modelllaeufe zulassen.
    match = re.fullmatch(r'/api/wam-ipe/wrs/([0-9]{10})/([0-9]{12})\.nc', path)
    if not match:
        raise ValueError('IPE05')
    cycle, stamp = match.groups()
    run = datetime.strptime(cycle, '%Y%m%d%H').replace(tzinfo=timezone.utc)
    target = datetime.strptime(stamp, '%Y%m%d%H%M').replace(tzinfo=timezone.utc)
    if not (now-timedelta(hours=24) <= run <= target <= now and target >= now-timedelta(hours=1)
            and run.hour % 6 == 3 and target.minute % 10 == 0):
        raise ValueError('WAM-IPE time')
    folder = f'{run.hour // 6 * 6:02d}'
    return (f'https://nomads.ncep.noaa.gov/pub/data/nccf/com/wfs/prod/wrs.{cycle[:8]}/{folder}/'
            f'wrs.t{folder}z.ipe05.{stamp[:8]}_{stamp[8:]}00.nc')


@lru_cache(maxsize=4)
def load_ipe(url):
    with urlopen(url, timeout=8) as response:
        data = response.read(512001)
    if not data.startswith(b'CDF\x02') or not 1024 < len(data) <= 512000:
        raise ValueError('NetCDF')
    return data


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".wasm": "application/wasm", ".bin": "application/octet-stream"}

    def end_headers(self):
        # Aenderungen sollen beim Neuladen sofort sichtbar sein.
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        super().end_headers()

    def do_POST(self):
        if self.path != '/usage.php':
            return self.send_error(404)
        # Der lokale Testserver registriert keine Programmstarts.
        self.send_response(204)
        self.end_headers()

    def do_GET(self):
        if not self.path.startswith('/api/wam-ipe/'):
            return super().do_GET()
        if self.headers.get('Sec-Fetch-Site', 'same-origin') != 'same-origin':
            return self.send_error(403)
        try:
            url = ipe_url(self.path, datetime.now(timezone.utc))
        except ValueError:
            return self.send_error(404)
        try:
            data = load_ipe(url)
        except (OSError, ValueError):
            return self.send_error(502)
        self.send_response(200)
        self.send_header('Content-type', 'application/x-netcdf')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def send_head(self):
        path = unquote(urlsplit(self.path).path)
        # Browser fordern das Symbol mitunter auch am Serverstamm an.
        if path == '/usage.php':
            self.send_response(204)
            self.end_headers()
            return None
        if path == '/favicon.ico':
            self.path = '/OpenSDR/assets/logo.png' if (ROOT / 'OpenSDR/assets/logo.png').is_file() else '/assets/logo.png'
            path = self.path
        target = (ROOT / path.lstrip('/')).resolve()
        if not target.is_relative_to(ROOT) or any(part.startswith('.') or part.lower() in ('node_modules', 'app_data') for part in Path(path).parts):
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
