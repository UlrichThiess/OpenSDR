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

USER_AGENT = 'OpenSDR/2.2.7.14 KiwiSDR relay'
DNS_FIELDS = ('resolvedHost', 'resolvedPort', 'resolvedIps', 'blockedIps')
DIRECTORIES = ('https://cdn.aethersdr.com/kiwi.json', 'http://rx.linkfanel.net/kiwisdr_com.js')
MAX_BYTES = 4 * 1024 * 1024
_cache = {}
_stream_errors = {}
_lock = threading.Lock()
_directory_lock = threading.Lock()
_requests = threading.BoundedSemaphore(12)
_streams = threading.BoundedSemaphore(32)


def with_diagnostics(error, diagnostics):
    if diagnostics:
        error.kiwi_diagnostics = dict(diagnostics)
    return error


def public_target(value, diagnostics=None):
    diagnostics = {} if diagnostics is None else diagnostics
    diagnostics.clear()
    if not isinstance(value, str) or len(value) > 1000 or re.search(r'[\x00-\x20\\]', value):
        raise ValueError('invalid_url')
    url = urlsplit(value)
    if url.scheme not in ('http', 'https') or not url.hostname or url.username or url.password or url.query or url.fragment:
        raise ValueError('invalid_url')
    if '%' in url.path or '..' in url.path or not re.fullmatch(r'[/A-Za-z0-9._~-]*', url.path):
        raise ValueError('invalid_url')
    port = url.port or (443 if url.scheme == 'https' else 80)
    diagnostics.update(resolvedHost=url.hostname, resolvedPort=port, resolvedIps=[], blockedIps=[])
    addresses = socket.getaddrinfo(url.hostname, port, type=socket.SOCK_STREAM)
    ips = list(dict.fromkeys(row[4][0] for row in addresses))
    blocked = [ip for ip in ips if not ipaddress.ip_address(ip).is_global or ipaddress.ip_address(ip).is_multicast]
    diagnostics.update(resolvedIps=ips, blockedIps=blocked)
    # Alle Antworten kontrollieren; danach direkt zur geprueften IP verbinden.
    if not addresses or blocked:
        raise with_diagnostics(ValueError('private_address'), diagnostics)
    return url, port, addresses[0]


def connect_public(value, timeout=8, diagnostics=None):
    diagnostics = {} if diagnostics is None else diagnostics
    sock = None
    try:
        url, port, address = public_target(value, diagnostics)
        sock = socket.socket(address[0], address[1], address[2])
        sock.settimeout(timeout)
        sock.connect(address[4])
        if url.scheme == 'https':
            sock = ssl.create_default_context().wrap_socket(sock, server_hostname=url.hostname)
        return url, sock
    except Exception as error:
        with_diagnostics(error, diagnostics)
        if sock is not None:
            sock.close()
        raise


def fetch_public(value, limit=MAX_BYTES, redirects=5, diagnostics=None):
    diagnostics = {} if diagnostics is None else diagnostics
    current, visited = value, set()
    deadline = time.monotonic() + 8
    for attempt in range(redirects + 1):
        if current in visited:
            raise with_diagnostics(ValueError('upstream_redirect_loop'), diagnostics)
        visited.add(current)
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise with_diagnostics(TimeoutError('upstream_timeout'), diagnostics)
        # Auch jeder Weiterleitungsschritt wird auf oeffentliche IPs geprueft.
        url, sock = connect_public(current, timeout=remaining, diagnostics=diagnostics)
        response = None
        try:
            path = url.path or '/'
            sock.sendall(('GET ' + path + ' HTTP/1.1\r\nHost: ' + url.netloc + '\r\nUser-Agent: ' + USER_AGENT
                          + '\r\nAccept: */*\r\nConnection: close\r\n\r\n').encode('ascii'))
            response = http.client.HTTPResponse(sock)
            response.begin()
            if response.status in (301, 302, 303, 307, 308):
                location = response.getheader('Location', '').strip()
                if response.getheader('X-Kiwi', '').lower() == 'not_found' or 'kiwi_not_found' in parse_qs(urlsplit(location).query, keep_blank_values=True):
                    raise ValueError('receiver_not_found')
                if not location:
                    raise ValueError('upstream_redirect_missing_location')
                if attempt == redirects:
                    raise ValueError('upstream_redirect_limit')
                current = urljoin(current, location)
                continue
            if response.status != 200:
                raise ValueError('upstream_http_' + str(response.status))
            body = bytearray()
            while len(body) <= limit:
                remaining = deadline - time.monotonic()
                if remaining <= 0:
                    raise TimeoutError('upstream_timeout')
                sock.settimeout(remaining)
                chunk = response.read1(min(65536, limit + 1 - len(body)))
                if not chunk:
                    return body.decode('utf-8', errors='replace')
                body.extend(chunk)
            raise ValueError('response_too_large')
        except (OSError, ValueError, http.client.HTTPException) as error:
            raise with_diagnostics(error, diagnostics)
        finally:
            if response is not None:
                response.close()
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
    diagnostics = {}
    started = time.perf_counter()
    text = fetch_public(url.rstrip('/') + '/status', 32768, diagnostics=diagnostics)
    latency_ms = round((time.perf_counter() - started) * 1000, 1)
    result = dict(line.split('=', 1) for line in text.splitlines() if '=' in line)
    result = {key.strip(): value.strip() for key, value in result.items()}
    if 'status' not in result or 'users_max' not in result:
        raise with_diagnostics(ValueError('not_kiwisdr'), diagnostics)
    # DNS-Metadaten stammen ausschliesslich aus der eigenen Aufloesung.
    for field in DNS_FIELDS:
        result.pop(field, None)
    result.update(diagnostics)
    result['latencyMs'] = latency_ms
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


def open_websocket(url, session, stream, key):
    # Auch Kiwi-Proxyserver leiten zu einem zweiten Host weiter. Jede neue
    # Adresse erneut pruefen und an die gepruefte oeffentliche IP binden.
    current = url.rstrip('/') + '/' + session + '/' + stream
    visited = set()
    diagnostics = {}
    deadline = time.monotonic() + 12
    accept = base64.b64encode(hashlib.sha1((key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').encode()).digest()).decode()
    for attempt in range(6):
        if current in visited:
            raise with_diagnostics(ValueError('websocket_redirect_loop'), diagnostics)
        visited.add(current)
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise with_diagnostics(TimeoutError('websocket_timeout'), diagnostics)
        target, upstream = connect_public(current, timeout=min(8, remaining), diagnostics=diagnostics)
        try:
            request = (f'GET {target.path} HTTP/1.1\r\nHost: {target.netloc}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n'
                       f'Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\nUser-Agent: {USER_AGENT}\r\n\r\n')
            upstream.sendall(request.encode('ascii'))
            header = bytearray()
            while not header.endswith(b'\r\n\r\n') and len(header) < 16384:
                remaining = deadline - time.monotonic()
                if remaining <= 0:
                    raise TimeoutError('websocket_timeout')
                upstream.settimeout(min(8, remaining))
                part = upstream.recv(1)
                if not part:
                    break
                header.extend(part)
            if not header.endswith(b'\r\n\r\n'):
                raise ValueError('upstream_websocket_header')
            lines = header.decode('latin1').split('\r\n')
            fields = dict((line.split(':', 1)[0].lower(), line.split(':', 1)[1].strip()) for line in lines[1:] if ':' in line)
            status = re.match(r'^HTTP/1\.[01] (\d{3})\b', lines[0])
            code = int(status[1]) if status else 0
            if code in (301, 302, 307, 308):
                if fields.get('x-kiwi', '').lower() == 'not_found' or 'kiwi_not_found' in parse_qs(urlsplit(fields.get('location', '')).query, keep_blank_values=True):
                    raise ValueError('receiver_not_found')
                if attempt == 5 or not fields.get('location'):
                    raise ValueError('websocket_redirect_limit')
                current = urljoin(current, fields['location'])
                upstream.close()
                continue
            if code != 101:
                raise ValueError('upstream_websocket_http_' + str(code))
            if fields.get('sec-websocket-accept') != accept:
                raise ValueError('upstream_websocket_accept')
            return upstream, accept
        except Exception as error:
            with_diagnostics(error, diagnostics)
            upstream.close()
            raise


class WebSocketFrameGuard:
    """Frames unveraendert bis einschliesslich Close durchlassen (RFC 6455)."""
    def __init__(self):
        self.header = bytearray()
        self.header_size = 2
        self.payload_left = 0
        self.close_frame = False
        self.closed = False
        self.trailing = False

    def feed(self, chunk):
        output, position = bytearray(), 0
        while position < len(chunk) and not self.closed:
            if self.payload_left:
                size = min(self.payload_left, len(chunk) - position)
                output.extend(chunk[position:position + size])
                position += size
                self.payload_left -= size
                if not self.payload_left and self.close_frame:
                    self.closed = True
                continue
            size = min(self.header_size - len(self.header), len(chunk) - position)
            self.header.extend(chunk[position:position + size])
            position += size
            if len(self.header) < self.header_size:
                continue
            if self.header_size == 2:
                length = self.header[1] & 127
                self.header_size = 2 + (2 if length == 126 else 8 if length == 127 else 0) + (4 if self.header[1] & 128 else 0)
                if len(self.header) < self.header_size:
                    continue
            length = self.header[1] & 127
            self.payload_left = int.from_bytes(self.header[2:4 if length == 126 else 10], 'big') if length >= 126 else length
            self.close_frame = self.header[0] & 15 == 8
            output.extend(self.header)
            self.header.clear()
            self.header_size = 2
            if not self.payload_left and self.close_frame:
                self.closed = True
        self.trailing = self.trailing or position < len(chunk)
        return bytes(output)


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
        raise with_diagnostics(ValueError('receiver_not_available'), {key: data[key] for key in DNS_FIELDS if key in data})
    upstream, accept = open_websocket(url, session, stream, key)
    try:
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
        closing = [None]
        for sock in (upstream, downstream):
            sock.settimeout(2)

        def copy(source, destination):
            frames = WebSocketFrameGuard()
            try:
                while not stop.is_set() and time.monotonic() - last_data[0] < 60:
                    if closing[0] is not None and time.monotonic() - closing[0] >= 3:
                        break
                    try:
                        payload = source.recv(65536)
                    except socket.timeout:
                        continue
                    if not payload:
                        break
                    data = frames.feed(payload)
                    if data:
                        destination.sendall(data)
                    last_data[0] = time.monotonic()
                    if frames.closed:
                        if frames.trailing:
                            handler.log_error('KiwiSDR: frames_after_close (%s)', stream)
                        if closing[0] is None:
                            closing[0] = time.monotonic()
                        break
            except OSError:
                pass
            finally:
                # Die Gegenrichtung darf den Close-Handshake noch beantworten.
                if not frames.closed:
                    stop.set()

        writer = threading.Thread(target=copy, args=(downstream, upstream), daemon=True)
        writer.start()
        copy(upstream, downstream)
        writer.join(3)
        stop.set()
    finally:
        upstream.close()


def error_code(error):
    if isinstance(error, TimeoutError):
        return 'upstream_timeout'
    if isinstance(error, socket.gaierror):
        return 'upstream_dns'
    if isinstance(error, ssl.SSLError):
        return 'upstream_tls'
    if isinstance(error, ValueError):
        return str(error)[:120]
    return 'upstream_network'


def error_payload(error):
    return {'error': error_code(error), **getattr(error, 'kiwi_diagnostics', {})}


def stream_error(url, session, stream, error=None):
    # Nur kurzlebige Fehler- und DNS-Diagnosen, keine Audiodaten. Die Browser-WebSocket-API
    # selbst liefert den HTTP-Ablehnungsgrund nicht an die Anwendung.
    with _lock:
        now = time.monotonic()
        for key, (date, _) in list(_stream_errors.items()):
            if now - date > 30:
                del _stream_errors[key]
        key = (url, session, stream)
        if error is not None:
            if len(_stream_errors) >= 128:
                del _stream_errors[next(iter(_stream_errors))]
            _stream_errors[key] = (now, error_payload(error))
        return _stream_errors.get(key, (0, {'error': None}))[1]


def send_json(handler, result, status=200):
    body = json.dumps(result, ensure_ascii=False).encode('utf-8')
    handler.send_response(status)
    handler.send_header('Content-Type', 'application/json; charset=utf-8')
    handler.send_header('Content-Length', str(len(body)))
    handler.send_header('Cache-Control', 'no-store')
    handler.end_headers()
    handler.wfile.write(body)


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
        elif parsed.path == '/api/kiwi/error':
            result = stream_error(get('url'), get('session'), get('stream'))
        elif stream:
            websocket(handler, get('url'), get('session'), get('stream'))
            return True
        else:
            handler.send_error(404)
            return True
        send_json(handler, result)
    except (OSError, ValueError, http.client.HTTPException) as error:
        handler.log_error('KiwiSDR: %s', str(error))
        if not getattr(handler, 'kiwi_upgraded', False):
            if stream:
                stream_error(get('url'), get('session'), get('stream'), error)
            # Nichterreichbarkeit ist ein Ergebnis der Statuspruefung. HTTP 200
            # vermeidet eine zweite Browsermeldung neben der Diagnosewarnung.
            send_json(handler, error_payload(error), 200 if parsed.path == '/api/kiwi/status' else 502)
    finally:
        slots.release()
    return True
