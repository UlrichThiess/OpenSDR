"""Bereitstellung ohne Netzwerk-Socket pruefen."""
from datetime import datetime, timezone
from unittest.mock import patch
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

    def test_lokal_keine_zaehlung(self):
        for method in ('GET', 'POST', 'HEAD'):
            code, headers, body = request('/usage.php',method)
            self.assertEqual((code,body),(204,b''))
        config = ET.parse(ROOT / 'web.config').getroot()
        self.assertIn('App_Data', {item.get('segment') for item in config.findall('.//hiddenSegments/add')})

    def test_favicon_und_desktop(self):
        self.assertIn(b'rel="icon"', request('/OpenSDR/desktop.html')[2])
        for root in [ROOT, ROOT / 'OpenSDR']:
            with patch.object(server, 'ROOT', root):
                for method in ('GET', 'HEAD'):
                    connection = Connection(f'{method} /favicon.ico HTTP/1.0\r\n\r\n'.encode())
                    QuietHandler(connection, ('127.0.0.1', 12345), None, directory=str(root))
                    header, body = bytes(connection.response).split(b'\r\n\r\n', 1)
                    self.assertIn(b'200 OK', header)
                    self.assertIn(b'Content-type: image/png', header)
                    self.assertEqual(body, (ROOT / 'OpenSDR/assets/logo.png').read_bytes() if method == 'GET' else b'')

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

    def test_noaa_nur_gueltige_modelllaeufe_und_zeiten(self):
        now = datetime(2026, 12, 23, 10, 20, tzinfo=timezone.utc)
        path = '/api/wam-ipe/'
        self.assertEqual(server.ipe_url(path+'wrs/2026122309/202612231020.nc', now),
                         'https://nomads.ncep.noaa.gov/pub/data/nccf/com/wfs/prod/wrs.20261223/06/wrs.t06z.ipe05.20261223_102000.nc')
        for invalid in ['https://example.org/', '../wrs/2026122309/202612231020.nc',
                        'wfs/2026122306/202612231020.nc', 'wrs/2026122309/202612231030.nc',
                        'wrs/2026122309/202612230910.nc', 'wrs/2026122309/202612231007.nc',
                        'wrs/2026122306/202612231020.nc', 'wrs/2026122315/202612231020.nc']:
            with self.subTest(path=invalid), self.assertRaises(ValueError):
                server.ipe_url(path+invalid,now)
        with patch.object(server,'load_ipe') as loader:
            self.assertEqual(request(path+'outside')[0],404)
            loader.assert_not_called()
            with patch.object(server,'ipe_url',return_value='fixed'):
                loader.return_value = b'CDF\x02'
                status, headers, body = request(path+'wrs/2026122309/202612231020.nc')
                self.assertEqual((status,body),(200,b'CDF\x02'))
                self.assertIn(b'application/x-netcdf',headers)
                loader.side_effect = OSError('offline')
                self.assertEqual(request(path+'wrs/2026122309/202612231020.nc')[0],502)

    def test_iis_startdokument_und_git_schutz(self):
        config = ET.parse(ROOT / 'web.config').getroot()
        self.assertEqual(config.find('./system.webServer/defaultDocument/files/add').get('value'), 'index.html')
        self.assertEqual(config.find('./system.webServer/directoryBrowse').get('enabled'), 'false')
        hidden = {item.get('segment') for item in config.findall('./system.webServer/security/requestFiltering/hiddenSegments/add')}
        self.assertTrue({'.git', '.github', 'node_modules'}.issubset(hidden))


if __name__ == '__main__':
    unittest.main()
