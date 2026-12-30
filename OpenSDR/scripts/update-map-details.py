"""python3 scripts/update-map-details.py VERZEICHNIS (pyshp, shapely >= 2.1, pyproj)
Entpackte Daten und WFS-Antworten im angegebenen Verzeichnis:
https://naturalearth.s3.amazonaws.com/10m_cultural/ne_10m_{admin_1_states_provinces_lines,admin_1_states_provinces,populated_places}.zip
https://download.geonames.org/export/dump/cities15000.zip
ign.json: https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=ADMINEXPRESS-COG-CARTO-PE.2026:arrondissement&SRSNAME=CRS:84&OUTPUTFORMAT=application/json
ign-regions.json: wie ign.json mit "region" anstelle von "arrondissement".
bkg.json: https://sgx.geodatenzentrum.de/wfs_vg1000?service=WFS&version=2.0.0&request=GetFeature&typeNames=vg1000:vg1000_krs&srsName=CRS:84&outputFormat=application/json
austria.json: https://www.statistik.gv.at/gs-open/GEODATA/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=GEODATA:STATISTIK_AUSTRIA_POLBEZ_20260101&outputFormat=application/json&srsName=EPSG:4326
https://data.geo.admin.ch/ch.swisstopo.swissboundaries3d/swissboundaries3d_2026-01/swissboundaries3d_2026-01_2056_5728.shp.zip
Lizenz und Quellen siehe THIRD_PARTY_NOTICES.md.
"""
import json
from pathlib import Path
import sys
import shapefile
from shapely.geometry import shape
from pyproj import Transformer
from shapely import STRtree, get_parts, transform, union_all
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
            if not capital and (population < 250000 or fields[7] in ('PPLX', 'PPLS', 'PPLL')):
                continue
            # Einzelne alte GeoNames-IDs verweisen auf gleichnamige Orte
            # in anderen Laendern. Deshalb das Land immer mit abgleichen.
            country = fields[8]
            name = names.get((country, int(fields[0]))) or by_name.get((country, fields[1]), fields[1])
            result.append([round(float(fields[5]), 5), round(float(fields[4]), 5), name, int(capital), population])
    # Reihenfolge fuer die Beschriftung bei wenig Platz.
    save('cities', sorted(result, key=lambda city: (-city[3], -city[4], city[2])))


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


def features(filename):
    data = json.loads((folder / filename).read_text(encoding='utf8'))
    assert len(data['features']) == data['numberMatched']
    for feature in data['features']:
        yield feature['properties'], shape(feature['geometry'])


def shared_borders(units, layers):
    # Pro Nachbarpaar nur die hoechste abweichende Verwaltungsebene zeichnen.
    # Damit erscheinen weder Kuesten noch ueberlagerte gestrichelte Linien.
    tree = STRtree([area for _, area in units])
    for i, (keys, area) in enumerate(units):
        for j in sorted(tree.query(area)):
            if j <= i:
                continue
            other, neighbor = units[j]
            level = next((k for k, pair in enumerate(zip(keys, other)) if pair[0] != pair[1]), None)
            if level is None or layers[level] is None:
                continue
            common = area.boundary.intersection(neighbor.boundary)
            parts = [line for line in get_parts(common) if line.geom_type == 'LineString' and line.length]
            if parts:
                for line in get_parts(linemerge(parts)):
                    border(layers[level], line, level > 0)


def label(labels, area, name, level):
    # Bei Inseln die groesste Teilflaeche nehmen.
    point = max(get_parts(area), key=lambda part: part.area).representative_point()
    labels.append([round(point.x, 4), round(point.y, 4), name, level])


def central_europe(lines, districts, labels):
    units = []
    for p, area in features('bkg.json'):
        if p['gf'] != 4:  # Landflaeche, keine zusaetzlichen Meeresanteile.
            continue
        units.append(((p['sn_l'], p['ags']), area))
        if p['sn_l'] not in ('02', '11'):
            label(labels, area, p['gen'], 2)
    shared_borders(units, [lines, districts])

    units = []
    for p, area in features('austria.json'):
        code = p['g_id']
        units.append(((code[0], code), area))
        label(labels, area, p['g_name'].replace('(Stadt)', '').strip(), 2)
    shared_borders(units, [lines, districts])

    # Nicht jeder Kanton ist in Bezirke unterteilt. Die Kantonsgrenzen
    # bleiben deshalb vollstaendig aus dem weltweiten Datensatz erhalten.
    units = []
    project = Transformer.from_crs(2056, 4326, always_xy=True).transform
    with shapefile.Reader(str(folder / 'swissBOUNDARIES3D_1_5_TLM_BEZIRKSGEBIET.shp')) as swiss:
        for item in swiss.iterShapeRecords():
            p = item.record
            area = transform(shape(item.shape.__geo_interface__), project, interleaved=False)
            units.append(((p.KANTONSNUM, p.BEZIRKSNUM), area))
            label(labels, area, p.NAME, 2)
    shared_borders(units, [None, districts])


def france(lines, provinces, districts, labels):
    units = []
    for p, area in features('ign-regions.json'):
        label(labels, area, p['nom_officiel'], 0)
    for p, area in features('ign.json'):
        units.append(((p['code_insee_de_la_region'], p['code_insee_du_departement'], p['code_insee']), area))
        label(labels, area, p['nom_officiel'], 2)
    shared_borders(units, [lines, provinces, districts])


def regions():
    lines, provinces, districts, labels = [], [], [], []
    # In diesen Laendern enthaelt Natural Earth feinere Einheiten als
    # die oberste Ebene. Keine statistischen Grossregionen der USA o.ae.
    grouped = {country: [] for country in ('ESP', 'ITA', 'BEL', 'GBR')}
    countries = {}
    with natural('admin_1_states_provinces_lines') as boundaries:
        for feature in boundaries.iterShapeRecords():
            country = feature.record.ADM0_A3
            if country in grouped or country in ('DEU', 'AUT', 'FRA'):
                continue
            geometry = feature.shape
            ends = list(geometry.parts) + [len(geometry.points)]
            for i, j in zip(ends, ends[1:]):
                if j-i > 1:
                    countries.setdefault(country, []).append(geometry.points[i:j])
    for parts in countries.values():
        for line in get_parts(linemerge(parts)):
            border(lines, line)

    with natural('admin_1_states_provinces') as states:
        for feature in states.iterShapeRecords():
            r = feature.record
            name = r.name_de or r.name or r.name_en
            country = r.adm0_a3
            if country in grouped:
                region = r.geonunit if country == 'GBR' else r.region
                area = shape(feature.shape.__geo_interface__)
                grouped[country].append(((region, r.adm1_code), area if area.is_valid else area.buffer(0)))
            if name and None not in (r.longitude, r.latitude):
                level = 1 if country in grouped or country == 'FRA' else 0
                labels.append([round(r.longitude, 4), round(r.latitude, 4), name, level])

    translated = {'Flemish': 'Flandern', 'Walloon': 'Wallonien', 'Capital Region': 'Brüssel',
                  'Scotland': 'Schottland', 'Northern Ireland': 'Nordirland', 'Canary Is.': 'Kanarische Inseln',
                  'Sicily': 'Sizilien', 'Apulia': 'Apulien', 'Lombardia': 'Lombardei', 'Cataluña': 'Katalonien'}
    for units in grouped.values():
        shared_borders(units, [lines, provinces])
        areas = {}
        for (region, code), area in units:
            areas.setdefault(region, []).append(area)
        for region, parts in areas.items():
            label(labels, union_all(parts), translated.get(region, region), 0)

    france(lines, provinces, districts, labels)
    central_europe(lines, districts, labels)
    labels.sort(key=lambda item: item[3])
    print(len(lines), 'Regionenlinien,', len(provinces), 'Provinzlinien,', len(districts), 'Bezirkslinien,', len(labels), 'Namen')
    save('regions', {'lines': lines, 'provinces': provinces, 'districts': districts, 'labels': labels})


cities()
regions()
