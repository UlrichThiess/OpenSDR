"""Relay mit simulierten Gegenstellen pruefen; keine oeffentlichen Empfangsplaetze."""
import base64
import hashlib
import io
import json
from pathlib import Path
import socket
import sys
import threading
import unittest
from unittest.mock import patch
from urllib.parse import urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'OpenSDR/scripts'))
import kiwi_relay as relay

ACTIVE = {'status': 'active', 'users': '0', 'users_max': '4', 'ext_api': '2'}


class Relay(unittest.TestCase):
    def setUp(self):
        relay._cache.clear(); relay._stream_errors.clear()

    def test_public_dns_is_pinned_and_private_or_mixed_answers_are_rejected(self):
        def answer(address):
            return (socket.AF_INET, socket.SOCK_STREAM, 6, '', (address, 8073))
        with patch.object(relay.socket, 'getaddrinfo', return_value=[answer('8.8.8.8')]):
            url, port, address = relay.public_target('http://receiver.example:8073/')
            self.assertEqual(port, 8073)
            self.assertEqual(address[4][0], '8.8.8.8')
        for forbidden in ('127.0.0.1', '10.0.0.1', '169.254.169.254', '192.168.1.1', '100.64.0.1', '0.0.0.0', '224.0.0.1'):
            with self.subTest(address=forbidden), patch.object(relay.socket, 'getaddrinfo', return_value=[answer('8.8.8.8'), answer(forbidden)]):
                with self.assertRaises(ValueError):
                    relay.public_target('http://receiver.example/')

    def test_invalid_urls_cannot_reach_network(self):
        for url in ('file:///etc/passwd', 'http://user:pass@example.com/', 'http://example.com/%2e%2e/', 'http://example.com/../admin',
                    'http://example.com/?target=private', 'http://example.com/\r\nHost: private', ''):
            with self.subTest(url=url), patch.object(relay.socket, 'getaddrinfo') as dns:
                with self.assertRaises(ValueError):
                    relay.public_target(url)
                dns.assert_not_called()

    def test_directory_is_data_not_executable_javascript(self):
        rows = relay.parse_directory('var kiwisdr_com = [{"name":"Example", "url":"http://example.com/"}]; alert("never");')
        self.assertEqual(rows[0]['name'], 'Example')
        with self.assertRaises(ValueError):
            relay.parse_directory('var receivers = [function(){return fetch("private")}];')
        rows = relay.parse_directory('<!-- name=Example -->\n<!-- url=http://example.com/ -->\n<!-- loc=A &amp; B -->')
        self.assertEqual(rows[0]['loc'], 'A & B')

    def test_mirror_object_schema_and_linkfanel_fallback(self):
        self.assertEqual(relay.parse_directory('{"schema":1,"receivers":[{"url":"http://example.com/"},{"url":"http://flagged.example/","flagged":true}]}'), [{'url': 'http://example.com/'}])
        for data in ('{"schema":2,"receivers":[{"url":"http://example.com/"}]}', '{"schema":1,"receivers":[]}'):
            with self.assertRaises(ValueError):
                relay.parse_directory(data)
        with patch.object(relay, 'fetch_public', side_effect=[OSError('mirror offline'), 'var receivers=[{"url":"http://example.com/"}];']) as fetch:
            data = relay.directory()
            self.assertEqual(data['source'], 'http://rx.linkfanel.net/kiwisdr_com.js')
            self.assertEqual(fetch.call_count, 2)

    def test_directory_cache_and_stale_fallback(self):
        with patch.object(relay, 'fetch_public', return_value='[{"name":"Example", "url":"http://example.com/"}]') as fetch:
            first = relay.directory()
            self.assertIs(relay.directory(), first)
            self.assertEqual(fetch.call_count, 1)
        first['fetchedAt'] -= 3601
        with patch.object(relay, 'fetch_public', side_effect=OSError('offline')):
            stale = relay.directory()
            self.assertTrue(stale['stale'])
            self.assertEqual(stale['receivers'], first['receivers'])

    def test_status_uses_no_websocket_and_caches_shortly(self):
        with patch.object(relay, 'fetch_public', return_value='status=active\nusers=1\nusers_max=4\next_api=2\nlatencyMs=9999\n') as fetch, patch.object(relay.time, 'perf_counter', side_effect=[10, 10.1234]) as clock:
            result = relay.receiver_status('http://receiver.example/')
            self.assertTrue(relay.permitted(result))
            self.assertEqual(result['latencyMs'], 123.4)
            self.assertIs(relay.receiver_status('http://receiver.example/'), result)
            self.assertEqual(clock.call_count, 2)
            fetch.assert_called_once_with('http://receiver.example/status', 32768, diagnostics={})

    def test_blocked_dns_answers_reach_http_json_and_stream_diagnosis_without_connecting(self):
        addresses = [(socket.AF_INET, socket.SOCK_STREAM, 6, '', (ip, 8073)) for ip in ('8.8.8.8', '8.8.8.8', '100.64.3.4')]
        addresses.append((socket.AF_INET6, socket.SOCK_STREAM, 6, '', ('fd00::4', 8073, 0, 0)))
        class Handler:
            headers = {'Host': 'localhost:4173'}
            path = '/api/kiwi/status?url=http%3A%2F%2Freceiver.example%3A8073%2F'
            wfile = io.BytesIO()
            def send_response(self, value): self.status = value
            def send_header(self, key, value): pass
            def end_headers(self): pass
            def log_error(self, *args): pass
        handler = Handler()
        with patch.object(relay.socket, 'getaddrinfo', return_value=addresses) as dns, patch.object(relay.socket, 'socket') as connect:
            self.assertTrue(relay.handle(handler))
            dns.assert_called_once(); connect.assert_not_called()
            with self.assertRaises(ValueError) as caught: relay.connect_public('http://receiver.example:8073/')
        data = json.loads(handler.wfile.getvalue())
        self.assertEqual(handler.status, 200)
        self.assertEqual(data, {'error': 'private_address', 'resolvedHost': 'receiver.example', 'resolvedPort': 8073,
                                'resolvedIps': ['8.8.8.8', '100.64.3.4', 'fd00::4'], 'blockedIps': ['100.64.3.4', 'fd00::4']})
        self.assertEqual(relay.stream_error('receiver', '123', 'SND', caught.exception), data)
        self.assertEqual(relay.stream_error('receiver', '123', 'SND'), data)
        self.assertEqual(relay.stream_error('other', '123', 'SND'), {'error': None})

    def test_timeout_keeps_resolved_ips_but_next_dns_failure_has_no_stale_ips(self):
        addresses = [(socket.AF_INET, socket.SOCK_STREAM, 6, '', ('8.8.8.8', 80))]
        details = {}
        with patch.object(relay.socket, 'getaddrinfo', return_value=addresses) as dns, patch.object(relay.socket, 'socket') as create:
            create.return_value.connect.side_effect = TimeoutError()
            with self.assertRaises(TimeoutError) as caught: relay.connect_public('http://receiver.example/', diagnostics=details)
            self.assertEqual(relay.error_payload(caught.exception)['resolvedIps'], ['8.8.8.8'])
            self.assertEqual(relay.error_payload(caught.exception)['error'], 'upstream_timeout')
            dns.assert_called_once(); create.return_value.close.assert_called_once()
        with patch.object(relay.socket, 'getaddrinfo', side_effect=socket.gaierror()):
            with self.assertRaises(socket.gaierror) as caught: relay.connect_public('http://missing.example/', diagnostics=details)
        self.assertEqual(relay.error_payload(caught.exception), {'error': 'upstream_dns', 'resolvedHost': 'missing.example',
                          'resolvedPort': 80, 'resolvedIps': [], 'blockedIps': []})

    def test_redirect_diagnoses_actual_target_and_status_cannot_forge_dns_metadata(self):
        class Socket:
            def __init__(self, response): self.input = io.BytesIO(response); self.closed = False
            def makefile(self, *args): return self.input
            def connect(self, address): pass
            def sendall(self, value): pass
            def settimeout(self, value): pass
            def close(self): self.closed = True
        def dns(host, port, **kwargs):
            return [(socket.AF_INET, socket.SOCK_STREAM, 6, '', ('100.64.3.4' if host == 'blocked.example' else '8.8.8.8', port))]
        first = Socket(b'HTTP/1.1 307 Redirect\r\nLocation: http://blocked.example:8074/status\r\n\r\n')
        with patch.object(relay.socket, 'getaddrinfo', side_effect=dns), patch.object(relay.socket, 'socket', return_value=first) as create:
            with self.assertRaises(ValueError) as caught: relay.fetch_public('http://proxy.example/status')
            create.assert_called_once()
        self.assertEqual(relay.error_payload(caught.exception), {'error': 'private_address', 'resolvedHost': 'blocked.example',
                          'resolvedPort': 8074, 'resolvedIps': ['100.64.3.4'], 'blockedIps': ['100.64.3.4']})
        self.assertTrue(first.closed)
        body = b'status=offline\nusers_max=4\nresolvedHost=forged\nresolvedIps=forged\nblockedIps=forged\n'
        sock = Socket(b'HTTP/1.1 200 OK\r\nContent-Length: ' + str(len(body)).encode() + b'\r\n\r\n' + body)
        with patch.object(relay.socket, 'getaddrinfo', side_effect=dns) as lookup, patch.object(relay.socket, 'socket', return_value=sock):
            data = relay.receiver_status('http://receiver.example:8073/')
            self.assertIs(relay.receiver_status('http://receiver.example:8073/'), data)
            lookup.assert_called_once()
        self.assertEqual(data['resolvedHost'], 'receiver.example'); self.assertEqual(data['resolvedPort'], 8073)
        self.assertEqual(data['resolvedIps'], ['8.8.8.8']); self.assertEqual(data['blockedIps'], [])

    def test_status_follows_long_proxy_chain_and_closes_previous_sockets(self):
        class Socket:
            def __init__(self, response):
                self.input = io.BytesIO(response); self.sent = bytearray(); self.closed = False
            def makefile(self, *args): return self.input
            def sendall(self, value): self.sent.extend(value)
            def settimeout(self, value): pass
            def close(self): self.closed = True
        urls = ['http://proxy.example/status', 'http://proxy.example:8073/status',
                'http://proxy2.example/status', 'http://proxy2.example:8073/status', 'http://receiver.example/status']
        responses = [Socket(('HTTP/1.1 307 Temporary Redirect\r\nLocation: ' + url + '\r\n\r\n').encode()) for url in urls[1:]]
        responses.append(Socket(b'HTTP/1.1 200 OK\r\nContent-Length: 22\r\n\r\nstatus=active\nusers=0\n'))
        used = []
        def connect(url, **kwargs):
            if used: self.assertTrue(used[-1].closed)
            self.assertEqual(url, urls[len(used)])
            sock = responses[len(used)]; used.append(sock); return urlsplit(url), sock
        with patch.object(relay, 'connect_public', side_effect=connect):
            self.assertEqual(relay.fetch_public(urls[0]), 'status=active\nusers=0\n')
        self.assertTrue(all(sock.closed for sock in responses))
        self.assertIn(b'Host: proxy2.example:8073', responses[3].sent)

    def test_status_redirect_diagnoses_loop_limit_missing_location_and_missing_kiwi(self):
        class Socket:
            def __init__(self, headers): self.input = io.BytesIO(('HTTP/1.1 307 Redirect\r\n' + headers + '\r\n').encode()); self.closed = False
            def makefile(self, *args): return self.input
            def sendall(self, value): pass
            def close(self): self.closed = True
        for headers, code in [('Location: /status\r\n', 'upstream_redirect_loop'), ('', 'upstream_redirect_missing_location'),
                              ('X-Kiwi: not_found\r\nLocation: /status/?kiwi_not_found\r\n', 'receiver_not_found'),
                              ('Location: /status/?kiwi_not_found\r\n', 'receiver_not_found')]:
            with self.subTest(code=code):
                sock = Socket(headers)
                with patch.object(relay, 'connect_public', return_value=(urlsplit('http://proxy.example/status'), sock)) as connect:
                    with self.assertRaisesRegex(ValueError, code): relay.fetch_public('http://proxy.example/status')
                    connect.assert_called_once()
                self.assertTrue(sock.closed)
        sock = Socket('Location: /other\r\n')
        with patch.object(relay, 'connect_public', return_value=(urlsplit('http://proxy.example/status'), sock)):
            with self.assertRaisesRegex(ValueError, 'upstream_redirect_limit'): relay.fetch_public('http://proxy.example/status', redirects=0)

    def test_status_redirect_keeps_private_address_protection_and_response_limit(self):
        class Socket:
            def __init__(self, response): self.input = io.BytesIO(response); self.closed = False
            def makefile(self, *args): return self.input
            def sendall(self, value): pass
            def settimeout(self, value): pass
            def close(self): self.closed = True
        redirect = Socket(b'HTTP/1.1 307 Redirect\r\nLocation: http://private.example/status\r\n\r\n')
        with patch.object(relay, 'connect_public', side_effect=[(urlsplit('http://public.example/status'), redirect), ValueError('private_address')]) as connect:
            with self.assertRaisesRegex(ValueError, 'private_address'): relay.fetch_public('http://public.example/status')
            self.assertEqual(connect.call_args.args[0], 'http://private.example/status')
        self.assertTrue(redirect.closed)
        response = Socket(b'HTTP/1.1 200 OK\r\nContent-Length: 5\r\n\r\n12345')
        with patch.object(relay, 'connect_public', return_value=(urlsplit('http://public.example/status'), response)):
            with self.assertRaisesRegex(ValueError, 'response_too_large'): relay.fetch_public('http://public.example/status', limit=4)
        self.assertTrue(response.closed)

    def test_frame_guard_preserves_payloads_and_fragmented_headers_but_ends_at_close(self):
        for masked in (False, True):
            mask = b'abcd' if masked else b''
            flag = 128 if masked else 0
            normal = bytes([0x82, flag | 4]) + mask + b'\x88\x00OK'
            medium = bytes([0x82, flag | 126]) + (300).to_bytes(2, 'big') + mask + b'x' * 300
            large = bytes([0x82, flag | 127]) + (70000).to_bytes(8, 'big') + mask + b'y' * 70000
            control = bytes([0x89, flag]) + mask
            close = bytes([0x88, flag | 2]) + mask + b'\x03\xe8'
            expected = normal + medium + large + control + close
            data = expected + normal
            for step in (1, 2, 7, 65536):
                with self.subTest(masked=masked, step=step):
                    guard = relay.WebSocketFrameGuard()
                    result = b''.join(guard.feed(data[i:i + step]) for i in range(0, len(data), step))
                    self.assertEqual(result, expected); self.assertTrue(guard.closed); self.assertTrue(guard.trailing)
            guard = relay.WebSocketFrameGuard()
            self.assertEqual(guard.feed(bytes([0x88, flag]) + mask + normal), bytes([0x88, flag]) + mask)
            self.assertTrue(guard.closed)

    def test_policy_rejects_unknown_disabled_password_offline_and_full(self):
        self.assertTrue(relay.permitted(ACTIVE))
        for changed in ({'ext_api': ''}, {'ext_api': '0'}, {'status': 'offline'}, {'offline': 'yes'}, {'status': 'private'}, {'auth': 'password'}, {'users': '4'}):
            self.assertFalse(relay.permitted({**ACTIVE, **changed}))

    def test_browser_origins(self):
        class Handler:
            headers = {'Host': '127.0.0.1:4173', 'Origin': 'http://127.0.0.1:4173'}
        self.assertTrue(relay.allowed_origin(Handler(), True))
        Handler.headers['Origin'] = 'https://attacker.example'
        self.assertFalse(relay.allowed_origin(Handler(), True))
        Handler.headers = {'Host': '127.0.0.1:4173'}
        self.assertFalse(relay.allowed_origin(Handler(), True))
        self.assertTrue(relay.allowed_origin(Handler()))
        Handler.headers = {'Host': '127.0.0.1:4173', 'Origin': 'https://opensdr.io'}
        with patch.dict(relay.os.environ, {'OPENSDR_KIWI_ORIGINS': 'https://opensdr.io'}):
            self.assertTrue(relay.allowed_origin(Handler(), True))

    def test_websocket_upgrade_and_binary_forwarding(self):
        key = base64.b64encode(b'0123456789abcdef').decode()
        accept = base64.b64encode(hashlib.sha1((key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').encode()).digest()).decode()
        frame = b'\x82\x04SND!'

        class Socket:
            def __init__(self):
                self.input = io.BytesIO(('HTTP/1.1 101 Switching Protocols\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n').encode() + frame)
                self.sent = bytearray()
            def sendall(self, value): self.sent.extend(value)
            def recv(self, size): return self.input.read(size)
            def settimeout(self, value): pass
            def close(self): self.closed = True

        class Downstream:
            def settimeout(self, value): pass
            def recv(self, size): raise socket.timeout()
            def sendall(self, value): self.sent.extend(value)
            sent = bytearray()

        class Handler:
            headers = {'Upgrade': 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': key}
            wfile = io.BytesIO()
            connection = Downstream()
            def send_response(self, value): self.status = value
            def send_header(self, key, value): pass
            def end_headers(self): pass

        upstream, handler = Socket(), Handler()
        with patch.object(relay, 'receiver_status', return_value=ACTIVE), patch.object(relay, 'connect_public', side_effect=lambda value, **kw: (urlsplit(value), upstream)):
            relay.websocket(handler, 'http://receiver.example/', '1700000000000', 'SND')
        self.assertEqual(handler.status, 101)
        self.assertEqual(bytes(handler.connection.sent), frame)
        self.assertIn(b'GET /1700000000000/SND HTTP/1.1', upstream.sent)
        self.assertIn(b'User-Agent: OpenSDR/', upstream.sent)
        self.assertTrue(upstream.closed)


    def test_close_handshake_keeps_both_directions_but_discards_late_data(self):
        close = b'\x88\x02\x03\xe8'
        masked_close = b'\x88\x82abcd' + bytes([3 ^ 97, 232 ^ 98])
        ready = threading.Event()
        class Upstream:
            sent = bytearray()
            def recv(self, size): return b'\x82\x04SND!' + close + b'\x82\x04late'
            def sendall(self, value): self.sent.extend(value)
            def settimeout(self, value): pass
            def close(self): self.closed = True
        class Downstream:
            sent = bytearray()
            def recv(self, size):
                if not ready.wait(1): raise socket.timeout()
                return masked_close + b'\x82\x00'
            def sendall(self, value): self.sent.extend(value); ready.set()
            def settimeout(self, value): pass
        class Handler:
            headers = {'Upgrade': 'websocket', 'Sec-WebSocket-Version': '13',
                       'Sec-WebSocket-Key': base64.b64encode(b'0123456789abcdef').decode()}
            wfile = io.BytesIO()
            connection = Downstream()
            errors = []
            def send_response(self, value): self.status = value
            def send_header(self, key, value): pass
            def end_headers(self): pass
            def log_error(self, *args): self.errors.append(args)
        upstream, handler = Upstream(), Handler()
        with patch.object(relay, 'receiver_status', return_value=ACTIVE), patch.object(relay, 'open_websocket', return_value=(upstream, 'accept')):
            relay.websocket(handler, 'http://receiver.example/', '1700000000000', 'SND')
        self.assertEqual(bytes(handler.connection.sent), b'\x82\x04SND!' + close)
        self.assertEqual(bytes(upstream.sent), masked_close)
        self.assertTrue(upstream.closed)
        self.assertEqual(len(handler.errors), 2)

    def test_real_handler_sends_http_1_1_upgrade(self):
        import serve
        key = base64.b64encode(b'0123456789abcdef').decode()
        accept = base64.b64encode(hashlib.sha1((key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').encode()).digest()).decode()
        class Browser:
            def __init__(self):
                self.input = io.BytesIO((
                    'GET /api/kiwi/stream?url=http%3A%2F%2Freceiver.example%2F&session=1700000000000&stream=SND HTTP/1.1\r\n'
                    'Host: localhost:4173\r\nOrigin: http://localhost:4173\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n'
                    'Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: ' + key + '\r\n\r\n').encode())
                self.output = bytearray()
            def makefile(self, *args): return self.input
            def sendall(self, value): self.output.extend(value)
            def recv(self, size): return b''
            def settimeout(self, value): pass
        class Upstream:
            def __init__(self):
                self.input = io.BytesIO(('HTTP/1.1 101 Switching Protocols\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n').encode())
            def sendall(self, value): pass
            def recv(self, size): return self.input.read(size)
            def settimeout(self, value): pass
            def close(self): pass
        class QuietHandler(serve.Handler):
            def log_message(self, *args): pass
        browser = Browser()
        with patch.object(relay, 'receiver_status', return_value=ACTIVE), patch.object(relay, 'connect_public', side_effect=lambda value, **kw: (urlsplit(value), Upstream())):
            QuietHandler(browser, ('127.0.0.1', 12345), None)
        self.assertTrue(bytes(browser.output).startswith(b'HTTP/1.1 101 '), bytes(browser.output))
        self.assertIn(('Sec-WebSocket-Accept: ' + accept).encode(), browser.output)

    def test_websocket_follows_port_and_host_redirects_with_same_session_and_stream(self):
        key = base64.b64encode(b'0123456789abcdef').decode()
        accept = base64.b64encode(hashlib.sha1((key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').encode()).digest()).decode()
        class Socket:
            def __init__(self, response):
                self.input = io.BytesIO(response.encode()); self.sent = bytearray(); self.closed = False
            def recv(self, size): return self.input.read(size)
            def sendall(self, value): self.sent.extend(value)
            def settimeout(self, value): pass
            def close(self): self.closed = True
        for stream in ('SND', 'W/F'):
            path = '/1700000000000/' + stream
            first = Socket('HTTP/1.1 307 Temporary Redirect\r\nLocation: http://proxy.example:8073' + path + '\r\n\r\n')
            second = Socket('HTTP/1.1 308 Permanent Redirect\r\nLocation: http://secondary.example:8073' + path + '\r\n\r\n')
            last = Socket('HTTP/1.1 101 Switching Protocols\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n')
            sockets = iter((first, second, last)); urls = []
            def connect(value, **kwargs):
                urls.append(value); return urlsplit(value), next(sockets)
            with patch.object(relay, 'connect_public', side_effect=connect):
                upstream, received_accept = relay.open_websocket('http://proxy.example/', '1700000000000', stream, key)
            self.assertEqual(received_accept, accept)
            self.assertEqual(urls, ['http://proxy.example' + path, 'http://proxy.example:8073' + path, 'http://secondary.example:8073' + path])
            self.assertTrue(first.closed and second.closed); self.assertFalse(last.closed)
            self.assertIn(('GET ' + path + ' HTTP/1.1\r\nHost: secondary.example:8073').encode(), last.sent)
            upstream.close()

    def test_websocket_redirect_rechecks_dns_and_rejects_private_targets(self):
        key = base64.b64encode(b'0123456789abcdef').decode()
        class Socket:
            def __init__(self):
                self.input = io.BytesIO(b'HTTP/1.1 307 Redirect\r\nLocation: http://private.example/1700000000000/SND\r\n\r\n')
                self.closed = False
            def connect(self, address): pass
            def sendall(self, value): pass
            def recv(self, size): return self.input.read(size)
            def settimeout(self, value): pass
            def close(self): self.closed = True
        upstream = Socket()
        def dns(host, port, **kwargs):
            return [(socket.AF_INET, socket.SOCK_STREAM, 6, '', ('127.0.0.1' if host == 'private.example' else '8.8.8.8', port))]
        with patch.object(relay.socket, 'getaddrinfo', side_effect=dns) as lookup, patch.object(relay.socket, 'socket', return_value=upstream) as connect:
            with self.assertRaisesRegex(ValueError, 'private_address'):
                relay.open_websocket('http://public.example/', '1700000000000', 'SND', key)
            self.assertEqual(lookup.call_count, 2); connect.assert_called_once()
        self.assertTrue(upstream.closed)

    def test_stream_error_details_are_bounded_expire_and_do_not_mix_receivers(self):
        self.assertEqual(relay.stream_error('one', '123', 'SND'), {'error': None})
        self.assertEqual(relay.stream_error('one', '123', 'SND', ValueError('upstream_websocket_http_404')), {'error': 'upstream_websocket_http_404'})
        self.assertEqual(relay.stream_error('two', '123', 'SND'), {'error': None})
        self.assertEqual(relay.stream_error('one', '123', 'W/F'), {'error': None})
        for i in range(150): relay.stream_error(str(i), '123', 'SND', TimeoutError())
        self.assertEqual(len(relay._stream_errors), 128)
        with patch.object(relay.time, 'monotonic', return_value=relay.time.monotonic() + 31):
            self.assertEqual(relay.stream_error('149', '123', 'SND'), {'error': None})
        self.assertEqual(len(relay._stream_errors), 0)


if __name__ == '__main__':
    unittest.main()
