"""Natural Earth 1:10m admin_0_countries -> lokale Maidenhead-Grenzen.
Aufruf im Projektverzeichnis mit Python 3 und Shapely 2. Quelle in THIRD_PARTY_NOTICES.md.
"""
import json
from pathlib import Path
import sys
from shapely.geometry import shape, mapping

codes = Path('src/band-plans.js').read_text().split("export const europe = '")[1].split("'")[0].split()
rows = []


def delta(n):
    # Vorzeichen und variable Laenge wie bei Encoded Polyline, 1/10000 Grad.
    n = 2 * n if n >= 0 else -2 * n - 1
    result = ''
    while n >= 32:
        result += chr(95 + n % 32)
        n //= 32
    return result + chr(63 + n)


def encode(ring):
    result = ''
    x = y = 0
    for lon, lat in ring:
        a, b = round(lon * 10000), round(lat * 10000)
        result += delta(a - x) + delta(b - y)
        x, y = a, b
    return result


for feature in json.loads(Path(sys.argv[1]).read_text())['features']:
    props = feature['properties']
    country = 'CY' if props['ADM0_A3'] == 'CYN' else props['ISO_A2_EH']
    if country not in codes:
        continue
    geom = shape(feature['geometry'])
    for part in geom.geoms if geom.geom_type == 'MultiPolygon' else [geom]:
        x, y = part.centroid.coords[0]
        if part.area < .00004 and country != 'VA' or not (-34 <= x <= 61 and y >= 25):
            continue
        code = 'SJ' if country == 'NO' and (y > 73 or x < 0 and y > 70) else country
        rings = [encode(ring) for ring in mapping(part.simplify(.001))['coordinates']]
        rows.append([code, [round(v, 4) for v in part.bounds], rings])
assert {r[0] for r in rows} == set(codes)
Path('src/locator-europe.js').write_text(
    '// Natural Earth 1:10m (Public Domain), scripts/locator-europe.py\nexport default [\n' +
    ',\n'.join(json.dumps(r, separators=(',', ':')) for r in sorted(rows)) + '\n];\n')
