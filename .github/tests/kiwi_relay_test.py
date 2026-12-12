"""Relay mit simulierten Gegenstellen pruefen; keine oeffentlichen Empfangsplaetze."""
import base64
import hashlib
import io
from pathlib import Path
import socket
import sys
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
        with patch.object(relay, 'fetch_public', return_value='status=active\nusers=1\nusers_max=4\next_api=2\n') as fetch:
            self.assertTrue(relay.permitted(relay.receiver_status('http://receiver.example/')))
            relay.receiver_status('http://receiver.example/')
            fetch.assert_called_once_with('http://receiver.example/status', 32768)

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
