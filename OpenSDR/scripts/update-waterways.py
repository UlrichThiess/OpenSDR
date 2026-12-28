"""Kartendaten erneuern: python3 scripts/update-waterways.py VERZEICHNIS
Benoetigt pyshp und die entpackten Natural-Earth-Shapefiles 5.0.0:
https://naturalearth.s3.amazonaws.com/10m_physical/ne_10m_{rivers_lake_centerlines,rivers_europe,lakes}.zip
https://naturalearth.s3.amazonaws.com/10m_cultural/ne_10m_ports.zip
Dazu als alsace.geojson die Schifffahrtswege von IGN / Agence de l'eau Rhin-Meuse:
https://geo.eau-rhin-meuse.fr/server/rest/services/GEORM/referentiel_milieu_eaux_superficielles/MapServer/4/query?where=1%3D1&outFields=*&outSR=4326&f=geojson
Lizenz und Quellen siehe THIRD_PARTY_NOTICES.md.
"""
import json
from pathlib import Path
import sys
import shapefile

folder = Path(sys.argv[1])
shapes = []
ports = []


def pack(delta):
    n = 2*delta if delta >= 0 else -2*delta-1
    result = ''
    while n >= 32:
        result += chr(95+(n & 31))
        n >>= 5
    return result + chr(63+n)


def add(kind, rank, name, segments):
    lines = []
    xs, ys = [], []
    for segment in segments:
        x = y = 0
        parts = []
        for lon, lat in segment:
            a, b = round(lon*10000), round(lat*10000)
            if parts and x == a and y == b:
                continue
            parts.extend([pack(a-x), pack(b-y)])
            x, y = a, b
            xs.append(a)
            ys.append(b)
        if len(parts) >= 4:
            lines.append(''.join(parts))
    if lines:
        shapes.append([min(xs), min(ys), max(xs), max(ys), kind, rank, name, lines])


for source in ['rivers_lake_centerlines', 'rivers_europe', 'lakes', 'ports']:
    with shapefile.Reader(str(folder / ('ne_10m_'+source+'.shp'))) as reader:
        for record in reader.iterShapeRecords():
            shape = record.shape
            props = record.record.as_dict()
            if source == 'ports':
                x, y = shape.points[0]
                ports.append([round(x, 4), round(y, 4), props['name']])
                continue
            if props['featurecla'] == 'Lake Centerline':
                continue
            name = props.get('name_de') or props.get('name') or ''
            offsets = list(shape.parts) + [len(shape.points)]
            parts = [shape.points[a:b] for a, b in zip(offsets, offsets[1:])]
            kind = 'lake' if source == 'lakes' else 'river'
            add(kind, props['scalerank'], name, parts)

routes = json.loads((folder / 'alsace.geojson').read_text(encoding='utf-8'))
for row in routes['features']:
    props = row['properties']
    name = (props.get('TOPONYME') or '').title()
    if (props.get('ME') or '').startswith("GRAND CANAL D'ALSACE"):
        name = "Grand Canal d’Alsace"
    add('canal', 4, name, [row['geometry']['coordinates']])

# Einzelne Binnenhaefen am Oberrhein (Quellen in THIRD_PARTY_NOTICES).
ports.extend([[7.59, 47.588, 'Basel-Kleinhüningen'],
              [7.59182, 47.60717, 'Weil am Rhein'],
              [7.81472, 48.59167, 'Kehl']])

target = Path(__file__).resolve().parents[1] / 'public/waterways.json'
target.write_text(json.dumps(dict(shapes=shapes, ports=ports), separators=(',', ':'), ensure_ascii=False)+'\n', encoding='utf-8')
print(len(shapes), 'Geometrien,', len(ports), 'Häfen,', target.stat().st_size, 'Bytes')
