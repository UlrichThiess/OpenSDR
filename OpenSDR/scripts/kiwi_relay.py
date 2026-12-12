"""KiwiSDR-Verzeichnis, Status und WebSocket-Relay (nur Python-Standardbibliothek)."""
import base64
from datetime import datetime
import hashlib
import html
import http.client
import ipaddress
import json
import os
import re
import socket
import ssl
import threading
import time
from urllib.parse import parse_qs, urljoin, urlsplit

USER_AGENT = 'OpenSDR/2.2.7.6 KiwiSDR relay'
DIRECTORIES = ('https://cdn.aethersdr.com/kiwi.json', 'http://rx.linkfanel.net/kiwisdr_com.js')
MAX_BYTES = 4 * 1024 * 1024
_cache = {}
_lock = threading.Lock()
_directory_lock = threading.Lock()
_requests = threading.BoundedSemaphore(12)
_streams = threading.BoundedSemaphore(32)


def public_target(value):
    if not isinstance(value, str) or len(value) > 1000 or re.search(r'[\x00-\x20\\]', value):
        raise ValueError('invalid_url')
    url = urlsplit(value)
    if url.scheme not in ('http', 'https') or not url.hostname or url.username or url.password or url.query or url.fragment:
        raise ValueError('invalid_url')
    if '%' in url.path or '..' in url.path or not re.fullmatch(r'[/A-Za-z0-9._~-]*', url.path):
        raise ValueError('invalid_url')
    port = url.port or (443 if url.scheme == 'https' else 80)
    addresses = socket.getaddrinfo(url.hostname, port, type=socket.SOCK_STREAM)
    # Alle Antworten kontrollieren; danach direkt zur geprueften IP verbinden.
    if not addresses or any((not ipaddress.ip_address(row[4][0]).is_global or ipaddress.ip_address(row[4][0]).is_multicast) for row in addresses):
        raise ValueError('private_address')
    return url, port, addresses[0]


def connect_public(value):
    url, port, address = public_target(value)
    sock = socket.socket(address[0], address[1], address[2])
    try:
        sock.settimeout(8)
        sock.connect(address[4])
        if url.scheme == 'https':
            sock = ssl.create_default_context().wrap_socket(sock, server_hostname=url.hostname)
        return url, sock
    except Exception:
        sock.close()
        raise


def fetch_public(value, limit=MAX_BYTES, redirects=3):
    url, sock = connect_public(value)
    try:
        path = url.path or '/'
        sock.sendall(('GET ' + path + ' HTTP/1.1\r\nHost: ' + url.netloc + '\r\nUser-Agent: ' + USER_AGENT
                      + '\r\nAccept: */*\r\nConnection: close\r\n\r\n').encode('ascii'))
        response = http.client.HTTPResponse(sock)
        response.begin()
        if response.status in (301, 302, 307, 308) and redirects:
            target = urljoin(value, response.getheader('Location', ''))
            return fetch_public(target, limit, redirects - 1)
        if response.status != 200:
            raise ValueError('upstream_http_' + str(response.status))
        body = response.read(limit + 1)
        if len(body) > limit:
            raise ValueError('response_too_large')
        return body.decode('utf-8', errors='replace')
    finally:
        sock.close()


def parse_directory(text):
    # HTTPS-Mirror: versioniertes JSON-Objekt mit Empfaengerliste.
    if text.lstrip().startswith('{'):
        data = json.loads(text)
        if data.get('schema') != 1 or not isinstance(data.get('receivers'), list):
            raise ValueError('directory_format')
        rows = [row for row in data['receivers'] if isinstance(row, dict) and row.get('url') and not row.get('flagged')]
        if not rows:
            raise ValueError('directory_format')
        return rows[:4000]
    # Linkfanel liefert eine JS-Zuweisung mit JSON-Nutzdaten. Kein eval.
    start = text.find('[')
    if start >= 0:
        try:
            rows, _ = json.JSONDecoder().raw_decode(text[start:])
            if isinstance(rows, list) and rows:
                return rows[:4000]
        except (ValueError, TypeError):
            pass
    # Offizielle HTML-Liste: Metadaten in aufeinanderfolgenden Kommentaren.
    rows, row = [], {}
    for comment in re.findall(r'<!--(.*?)-->', text, re.S):
        for key, value in re.findall(r'^\s*([a-z_]+)\s*=\s*(.*?)\s*$', comment, re.M):
            if key == 'name' and row.get('url'):
                rows.append(row)
                row = {}
            row[key] = html.unescape(value.strip('"'))
    if row.get('url'):
        rows.append(row)
    if not rows:
        raise ValueError('directory_format')
    return rows[:4000]


def directory():
    # Gemeinsamer Cache: Oeffentliche Verzeichnisse hoechstens stuendlich laden.
    with _directory_lock:
        cached = _cache.get('directory')
        retry_at = _cache.get('directory_retry', 0)
        if time.monotonic() < retry_at:
            if cached:
                return {**cached, 'stale': True}
            raise ValueError('directory_unavailable')
        if cached and time.time() - cached['fetchedAt'] < 3600:
            return cached
        for source in DIRECTORIES:
            try:
                text = fetch_public(source)
                rows = parse_directory(text)
                stale = False
                if text.lstrip().startswith('{'):
                    date = json.loads(text).get('fetched_at')
                    if date:
                        stale = time.time() - datetime.fromisoformat(date.replace('Z', '+00:00')).timestamp() > 21600
                result = {'receivers': rows, 'source': source, 'fetchedAt': time.time(), 'stale': stale}
                _cache['directory'] = result
                return result
            except (OSError, ValueError, http.client.HTTPException):
                continue
        _cache['directory_retry'] = time.monotonic() + 60
        if cached:
            return {**cached, 'stale': True}
        raise ValueError('directory_unavailable')


def receiver_status(url):
    key = 'status:' + url
    with _lock:
        cached = _cache.get(key)
        if cached and time.monotonic() - cached[0] < 15:
            return cached[1]
    text = fetch_public(url.rstrip('/') + '/status', 32768)
    result = dict(line.split('=', 1) for line in text.splitlines() if '=' in line)
    result = {key.strip(): value.strip() for key, value in result.items()}
    if 'status' not in result or 'users_max' not in result:
        raise ValueError('not_kiwisdr')
    with _lock:
        if len(_cache) > 5000:
            for old in list(_cache):
                if old.startswith('status:'):
                    _cache.pop(old, None)
        _cache[key] = (time.monotonic(), result)
    return result


def permitted(data):
    try:
        return data.get('status') == 'active' and data.get('auth') != 'password' and data.get('offline') != 'yes' and int(data.get('ext_api', '0')) > 0 and int(data['users']) < int(data['users_max'])
    except (ValueError, KeyError):
        return False


def allowed_origin(handler, websocket=False):
    origin = handler.headers.get('Origin')
    configured = {item.strip().rstrip('/') for item in os.environ.get('OPENSDR_KIWI_ORIGINS', '').split(',') if item.strip()}
    host = handler.headers.get('Host', '')
    if not origin:
        return not websocket and handler.headers.get('Sec-Fetch-Site', '') not in ('cross-site',)
    return origin.rstrip('/') in configured or origin in ('http://' + host, 'https://' + host)


def websocket(handler, url, session, stream):
    if not re.fullmatch(r'\d{10,16}', session) or stream not in ('SND', 'W/F'):
        raise ValueError('invalid_stream')
    if handler.headers.get('Upgrade', '').lower() != 'websocket' or handler.headers.get('Sec-WebSocket-Version') != '13':
        raise ValueError('websocket_required')
    key = handler.headers.get('Sec-WebSocket-Key', '')
    try:
        if len(base64.b64decode(key, validate=True)) != 16:
            raise ValueError('invalid_key')
    except Exception as error:
        raise ValueError('invalid_key') from error
    data = receiver_status(url)
    # W/F teilt denselben Empfangskanal mit SND; dieser kann inzwischen den
    # letzten freien Platz belegen. API-Freigabe gilt trotzdem fuer beide.
    if not permitted(data) and not (stream == 'W/F' and data.get('status') == 'active' and int(data.get('ext_api', '0')) > 0):
        raise ValueError('receiver_not_available')
    target, upstream = connect_public(url)
    try:
        path = target.path.rstrip('/') + '/' + session + '/' + stream
        request = (f'GET {path} HTTP/1.1\r\nHost: {target.netloc}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n'
                   f'Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\nUser-Agent: {USER_AGENT}\r\n\r\n')
        upstream.sendall(request.encode('ascii'))
        header = bytearray()
        while not header.endswith(b'\r\n\r\n') and len(header) < 16384:
            part = upstream.recv(1)
            if not part:
                break
            header.extend(part)
        lines = header.decode('latin1').split('\r\n')
        fields = dict((line.split(':', 1)[0].lower(), line.split(':', 1)[1].strip()) for line in lines[1:] if ':' in line)
        accept = base64.b64encode(hashlib.sha1((key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').encode()).digest()).decode()
        if not re.match(r'^HTTP/1\.[01] 101\b', lines[0]) or fields.get('sec-websocket-accept') != accept:
            raise ValueError('upstream_websocket_rejected')
        handler.protocol_version = 'HTTP/1.1'
        handler.kiwi_upgraded = True
        handler.send_response(101)
        handler.send_header('Upgrade', 'websocket')
        handler.send_header('Connection', 'Upgrade')
        handler.send_header('Sec-WebSocket-Accept', accept)
        handler.end_headers()
        handler.wfile.flush()
        handler.close_connection = True
        downstream = handler.connection
        stop = threading.Event()
        last_data = [time.monotonic()]
        for sock in (upstream, downstream):
            sock.settimeout(2)

        def copy(source, destination):
            try:
                while not stop.is_set() and time.monotonic() - last_data[0] < 60:
                    try:
                        payload = source.recv(65536)
                    except socket.timeout:
                        continue
                    if not payload:
                        break
                    destination.sendall(payload)
                    last_data[0] = time.monotonic()
            except OSError:
                pass
            finally:
                stop.set()

        writer = threading.Thread(target=copy, args=(downstream, upstream), daemon=True)
        writer.start()
        copy(upstream, downstream)
        writer.join(3)
    finally:
        upstream.close()


def handle(handler):
    parsed = urlsplit(handler.path)
    if not parsed.path.startswith('/api/kiwi/'):
        return False
    stream = parsed.path == '/api/kiwi/stream'
    if not allowed_origin(handler, stream):
        handler.send_error(403)
        return True
    slots = _streams if stream else _requests
    if not slots.acquire(blocking=False):
        handler.send_error(503)
        return True
    try:
        params = parse_qs(parsed.query)
        get = lambda key: params.get(key, [''])[0]
        if parsed.path == '/api/kiwi/directory':
            result = directory()
        elif parsed.path == '/api/kiwi/status':
            result = receiver_status(get('url'))
        elif stream:
            websocket(handler, get('url'), get('session'), get('stream'))
            return True
        else:
            handler.send_error(404)
            return True
        body = json.dumps(result, ensure_ascii=False).encode('utf-8')
        handler.send_response(200)
        handler.send_header('Content-Type', 'application/json; charset=utf-8')
        handler.send_header('Content-Length', str(len(body)))
        handler.end_headers()
        handler.wfile.write(body)
    except (OSError, ValueError, http.client.HTTPException) as error:
        handler.log_error('KiwiSDR: %s', str(error))
        if not getattr(handler, 'kiwi_upgraded', False):
            handler.send_error(502, 'KiwiSDR unavailable')
    finally:
        slots.release()
    return True
