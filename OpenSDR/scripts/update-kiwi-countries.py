"""Laendergrenzen aus Natural Earth (Public Domain) fuer KiwiSDR aktualisieren."""
import json
import sys
from pathlib import Path
from urllib.request import urlopen

root = Path(__file__).resolve().parents[1]
source = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson'
with open(sys.argv[1]) if len(sys.argv) > 1 else urlopen(source, timeout=30) as response:
    data = json.load(response)
codes = {'Europe': 'EU', 'Asia': 'AS', 'Africa': 'AF', 'North America': 'NA', 'South America': 'SA', 'Oceania': 'OC', 'Antarctica': 'AN'}


def distance(point, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    t = max(0, min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / (dx * dx + dy * dy))) if dx or dy else 0
    return (point[0] - a[0] - t * dx) ** 2 + (point[1] - a[1] - t * dy) ** 2


def simplify(points):
    keep, stack = {0, len(points) - 1}, [(0, len(points) - 1)]
    while stack:
        a, b = stack.pop()
        if b - a < 2:
            continue
        length, i = max((distance(points[j], points[a], points[b]), j) for j in range(a + 1, b))
        if length > .02 ** 2:
            keep.add(i)
            stack.extend([(a, i), (i, b)])
    if len(keep) < 4:
        keep = range(len(points))
    return [[round(x, 3), round(y, 3)] for x, y in (points[i] for i in sorted(keep))]


regions, countries = [], {}
for feature in data['features']:
    p, g = feature['properties'], feature['geometry']
    code = p['ISO_A2_EH']
    if len(code) != 2 or not code.isalpha():
        continue
    countries[code] = codes.get(p['CONTINENT'], 'unknown')
    polygons = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
    for polygon in polygons:
        rings = [simplify(ring) for ring in polygon]
        bounds = [min(v[0] for v in rings[0]), min(v[1] for v in rings[0]), max(v[0] for v in rings[0]), max(v[1] for v in rings[0])]
        regions.append([code, bounds, rings])
output = '// Natural Earth 1:50m admin_0_countries, Public Domain.\n// Quelle und Verarbeitung: THIRD_PARTY_NOTICES.md.\n'
output += 'export const countryContinents = ' + json.dumps(countries, separators=(',', ':'), sort_keys=True) + ';\n'
output += 'export default ' + json.dumps(regions, separators=(',', ':')) + ';\n'
(root / 'src/kiwi-country-regions.js').write_text(output)
print('Laender:', len(countries), 'Teilflaechen:', len(regions), 'Bytes:', len(output))
