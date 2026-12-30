"""python3 scripts/update-map-details.py VERZEICHNIS (pyshp, shapely)
Entpackte Daten und ign.json im angegebenen Verzeichnis:
https://naturalearth.s3.amazonaws.com/10m_cultural/ne_10m_{admin_1_states_provinces_lines,admin_1_states_provinces,populated_places}.zip
https://download.geonames.org/export/dump/cities15000.zip
ign.json: https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=ADMINEXPRESS-COG-CARTO-PE.2026:arrondissement&SRSNAME=CRS:84&OUTPUTFORMAT=application/json
Lizenz und Quellen siehe THIRD_PARTY_NOTICES.md.
"""
import json
from pathlib import Path
import sys
import shapefile
from shapely.geometry import shape
from shapely.ops import linemerge

folder = Path(sys.argv[1])


def save(name, data):
    path = Path(__file__).resolve().parents[1] / 'public' / (name+'.json')
    path.write_text(json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(',', ':'))+'\n', encoding='utf8')
    print(name, path.stat().st_size, 'Bytes')


def natural(name):
    return shapefile.Reader(str(folder / ('ne_10m_'+name+'.shp')))


def cities():
    with natural('populated_places') as places:
        names, by_name = {}, {}
        for r in places.iterRecords():
            if not r.NAME_DE:
                continue
            if r.GEONAMESID:
                names[r.ISO_A2, int(r.GEONAMESID)] = r.NAME_DE
            by_name[r.ISO_A2, r.NAME_EN] = r.NAME_DE
    result = []
    with (folder / 'cities15000.txt').open(encoding='utf8') as stream:
        for line in stream:
            fields = line.split('\t')
            capital, population = fields[7] == 'PPLC', int(fields[14])
            if not capital and (population <= 1000000 or fields[7] == 'PPLX'):
                continue
            # Einzelne alte GeoNames-IDs verweisen auf gleichnamige Orte
            # in anderen Laendern. Deshalb das Land immer mit abgleichen.
            country = fields[8]
            name = names.get((country, int(fields[0]))) or by_name.get((country, fields[1]), fields[1])
            result.append([round(float(fields[5]), 5), round(float(fields[4]), 5), name, int(capital), population])
    # Reihenfolge fuer die Beschriftung bei wenig Platz.
    save('metropolises', sorted(result, key=lambda city: (-city[3], -city[4], city[2])))


def pack(delta):
    n = 2*delta if delta >= 0 else -2*delta-1
    result = ''
    while n >= 32:
        result += chr(95+(n & 31))
        n >>= 5
    return result + chr(63+n)


def border(lines, line, district=False):
    # Gleiche Differenzkodierung wie bei den Gewaessern, mit Ausschnitt je Linie.
    line = line.simplify(.0008 if district else .003, preserve_topology=False)
    if line.is_empty or line.length == 0:
        return
    x = y = 0
    code = []
    for lon, lat in line.coords:
        tx, ty = round(lon*10000), round(lat*10000)
        code.extend([pack(tx-x), pack(ty-y)])
        x, y = tx, ty
    lines.append([*(round(v*10000) for v in line.bounds), ''.join(code)])


def regions():
    lines, districts, labels = [], [], []
    countries = {}
    with natural('admin_1_states_provinces_lines') as boundaries:
        for feature in boundaries.iterShapeRecords():
            if feature.record.ADM0_A3 == 'FRA':
                continue
            geometry = feature.shape
            ends = list(geometry.parts) + [len(geometry.points)]
            for i, j in zip(ends, ends[1:]):
                if j-i > 1:
                    countries.setdefault(feature.record.ADM0_A3, []).append(geometry.points[i:j])
    for parts in countries.values():
        merged = linemerge(parts)
        for line in getattr(merged, 'geoms', [merged]):
            border(lines, line)
    with natural('admin_1_states_provinces') as provinces:
        for feature in provinces.iterShapeRecords():
            r = feature.record
            name = r.name_de or r.name or r.name_en
            if name and None not in (r.longitude, r.latitude):
                labels.append([round(r.longitude, 4), round(r.latitude, 4), name, 0])

    # In Frankreich Departements und Arrondissements aus demselben
    # Liniennetz gewinnen. Keine doppelten Grenzen oder Kuesten einzeichnen.
    source = json.loads((folder / 'ign.json').read_text(encoding='utf8'))
    assert len(source['features']) == source['numberMatched']
    seen, shared = {}, [[], []]
    for item in source['features']:
        p = item['properties']
        department = p['code_insee_du_departement']
        geom = shape(item['geometry'])
        point = geom.representative_point()
        labels.append([round(point.x, 4), round(point.y, 4), p['nom_officiel'], 1])
        for polygon in geom.geoms:
            for ring in [polygon.exterior, *polygon.interiors]:
                points = list(ring.coords)
                for a, b in zip(points, points[1:]):
                    edge = (a, b) if a < b else (b, a)
                    if edge in seen:
                        shared[seen.pop(edge) == department].append(edge)
                    else:
                        seen[edge] = department
    for district, edges in enumerate(shared):
        for line in linemerge(edges).geoms:
            border(districts if district else lines, line, district)
    print(len(lines), 'Grenzen,', len(districts), 'Arrondissementgrenzen,', len(labels), 'Namen')
    save('regions', {'lines': lines, 'districts': districts, 'labels': labels})


cities()
regions()
