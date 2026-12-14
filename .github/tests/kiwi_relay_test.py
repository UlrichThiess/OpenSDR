"""Sicherstellen, dass die fruehere Vermittlung dauerhaft abgeschaltet ist."""
import importlib.util
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('server_test', ROOT / '.github/tests/server.test.py')
server = importlib.util.module_from_spec(spec)
spec.loader.exec_module(server)


class DirectReception(unittest.TestCase):
    def test_static_only(self):
        for route in ['directory', 'status', 'stream', 'error']:
            with self.subTest(route=route):
                self.assertEqual(server.request('/api/kiwi/' + route)[0], 404)

    def test_no_service_in_build_or_website(self):
        for path in ['OpenSDR/assets/app.js', 'OpenSDR/index.html', 'web.config', 'index.html']:
            with self.subTest(path=path):
                data = (ROOT / path).read_bytes()
                self.assertNotIn(b'/api/kiwi/', data)
                self.assertNotIn(b'OPENSDR_KIWI_ORIGINS', data)


if __name__ == '__main__':
    unittest.main()
