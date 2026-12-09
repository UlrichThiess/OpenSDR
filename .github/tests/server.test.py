"""Bereitstellung ohne Netzwerk-Socket pruefen."""
import importlib.util
import io
from pathlib import Path
import unittest
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('opensdr_server', ROOT / 'OpenSDR/scripts/serve.py')
server = importlib.util.module_from_spec(spec)
spec.loader.exec_module(server)
server.ROOT = ROOT


class Connection:
    def __init__(self, request):
        self.request = io.BytesIO(request)
        self.response = bytearray()

    def makefile(self, *args):
        return self.request

    def sendall(self, data):
        self.response.extend(data)


class QuietHandler(server.Handler):
    def log_message(self, *args):
        pass


def request(path, method='GET'):
    connection = Connection(f'{method} {path} HTTP/1.0\r\n\r\n'.encode())
    QuietHandler(connection, ('127.0.0.1', 12345), None, directory=str(ROOT))
    header, body = bytes(connection.response).split(b'\r\n\r\n', 1)
    return int(header.split()[1]), header, body


class Deployment(unittest.TestCase):
    def test_webseite_und_programm(self):
        for url, path in [('/', 'index.html'), ('/OpenSDR/index.html', 'OpenSDR/index.html'), ('/OpenSDR/assets/app.js', 'OpenSDR/assets/app.js'), ('/OpenSDR/vendor/runtime.js', 'OpenSDR/vendor/runtime.js')]:
            with self.subTest(url=url):
                status, header, body = request(url)
                self.assertEqual(status, 200)
                self.assertEqual(body, (ROOT / path).read_bytes())
                self.assertIn(b'Cache-Control: no-store', header)

    def test_rsp_laufzeit_und_firmware_mime_typen(self):
        for name, mime in [('openrsp.wasm', 'application/wasm'), ('fw_rspduo.bin', 'application/octet-stream')]:
            status, header, body = request('/OpenSDR/vendor/openrsp/' + name)
            self.assertEqual(status, 200)
            self.assertIn(('Content-type: ' + mime).encode(), header)
            self.assertEqual(body, (ROOT / 'OpenSDR/vendor/openrsp' / name).read_bytes())
        config = ET.parse(ROOT / 'web.config').getroot()
        types = {item.get('fileExtension'): item.get('mimeType') for item in config.findall('./system.webServer/staticContent/mimeMap')}
        self.assertEqual(types['.wasm'], 'application/wasm')
        self.assertEqual(types['.bin'], 'application/octet-stream')

    def test_private_verzeichnisse_auch_fuer_head_gesperrt(self):
        for method in ['GET', 'HEAD']:
            for url in ['/.git/config', '/%2egit/config', '/.github/workflows/ci.yml', '/OpenSDR/node_modules/vite/package.json', '/../index.html', '/OpenSDR/assets/']:
                with self.subTest(method=method, url=url):
                    self.assertEqual(request(url, method)[0], 404)

    def test_iis_startdokument_und_git_schutz(self):
        config = ET.parse(ROOT / 'web.config').getroot()
        self.assertEqual(config.find('./system.webServer/defaultDocument/files/add').get('value'), 'index.html')
        self.assertEqual(config.find('./system.webServer/directoryBrowse').get('enabled'), 'false')
        hidden = {item.get('segment') for item in config.findall('./system.webServer/security/requestFiltering/hiddenSegments/add')}
        self.assertTrue({'.git', '.github', 'node_modules'}.issubset(hidden))


if __name__ == '__main__':
    unittest.main()
