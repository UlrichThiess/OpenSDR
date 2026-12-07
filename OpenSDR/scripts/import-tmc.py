#!/usr/bin/env python3
"""BASt LCL 22.0 / ECL 4.01 in die lokale Browser-Tabelle umwandeln.

Aufruf: python3 scripts/import-tmc.py /pfad/lcl-download.zip
Nur Python-Standardbibliothek; kein Netzwerkzugriff beim Import oder Empfang.
"""
import csv
import hashlib
import io
import json
from pathlib import Path
import re
import sys
import xml.etree.ElementTree as ET
import zipfile
from tmc_regions import add_regions

ROOT = Path(__file__).resolve().parents[1]
EXPECTED = 'b2aca5b53d663526568696ff2e9b2d7ffdf27be6ddd5fb991824804dacd107e2'
archive = Path(sys.argv[1]).read_bytes()
if hashlib.sha256(archive).hexdigest() != EXPECTED:
    raise SystemExit('Unbekannter BASt-Datenstand: SHA-256 stimmt nicht mit LCL 22.0 ueberein.')
z = zipfile.ZipFile(io.BytesIO(archive))


def dat(name):
    path = next(p for p in z.namelist() if p.endswith('/' + name + '.DAT'))
    return list(csv.DictReader(io.StringIO(z.read(path).decode('utf-8-sig')), delimiter=';'))


names = {r['NID']: r['NAME'].strip() for r in dat('NAMES')}
roads = {r['LCD']: r for r in dat('ROADS') + dat('SEGMENTS')}
offsets = {r['LCD']: r for r in dat('POFFSETS') + dat('SOFFSETS')}


def road_for(row):
    seen = set()
    while row and row['LCD'] not in seen:
        seen.add(row['LCD'])
        if row.get('ROADNUMBER'):
            return row['ROADNUMBER'].strip()
        row = roads.get(row.get('ROA_LCD') or row.get('SEG_LCD'))
    return ''


locations = {}
location_rows = dat('POINTS') + list(roads.values()) + dat('ADMINISTRATIVEAREA') + dat('OTHERAREAS')
for row in location_rows:
    code = row['LCD']
    offset = offsets.get(code, {})
    # Name, Strasse, negativer/positiver Nachbar. Keine unsichere Ableitung
    # einer Fahrtrichtung aus Strassen-Endpunkten oder geographischen Koordinaten.
    name = names.get(row.get('N1ID') or row.get('NID'), '')
    second = names.get(row.get('N2ID'), '')
    if second and second != name:
        name = ' – '.join(filter(None, [name, second]))
    locations[code] = [name or names.get(row.get('RNID'), ''), road_for(row),
                       int(offset.get('NEG_OFF_LCD') or 0), int(offset.get('POS_OFF_LCD') or 0)]

regions = add_regions(locations, location_rows, names)

x = zipfile.ZipFile(io.BytesIO(z.read(next(p for p in z.namelist() if '/ECL_' in p))))
ns = {'s': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
strings = [''.join(t.text or '' for t in s.iterfind('.//s:t', ns))
           for s in ET.fromstring(x.read('xl/sharedStrings.xml')).findall('s:si', ns)]


def sheet(number):
    for row in ET.fromstring(x.read(f'xl/worksheets/sheet{number}.xml')).findall('s:sheetData/s:row', ns):
        cells = {}
        for cell in row:
            value = cell.find('s:v', ns)
            if value is not None:
                cells[re.sub(r'\d', '', cell.get('r'))] = (strings[int(value.text)] if cell.get('t') == 's' else value.text).strip()
        yield cells


events = {}
for number in [1, 3]:
    for row in sheet(number):
        cols = ('G', 'D', 'E', 'F', 'I', 'J', 'K', 'M', 'H') if number == 1 else ('F', 'C', 'D', 'E', 'H', 'I', 'J', 'L', 'G')
        code, german, singular, plural, quantifier, duration, direction, update, nature = cols
        if not row.get(code, '').isdigit() or not row.get('B'):
            continue
        key = str(int(row[code]))
        if key in events:
            raise ValueError('Doppelter Ereigniscode ' + key)
        events[key] = {
            'de': row.get(german) or row.get('C', ''), 'en': row['B'],
            'one': row.get(singular, ''), 'many': row.get(plural, ''),
            'q': int(row[quantifier]) if row.get(quantifier, '').isdigit() else None,
            'duration': row.get(duration, ''), 'both': row.get(direction) == '2',
            'update': int(row.get(update) or 0), 'silent': row.get(nature) == 'S'
        }
supplementary = {str(int(r['D'])): [r.get('C', ''), r['B']] for r in sheet(2)
                 if r.get('D', '').isdigit() and r.get('B')}
data = {'country': 'DE', 'ecc': 224, 'countryCodes': [1, 13], 'table': 1, 'version': '22.0',
        'eventVersion': '4.01', 'attribution': 'BASt — LCL 22.0 / ECL 4.01, CC BY 4.0',
        'regions': regions, 'regionType': 7,
        'locations': dict(sorted(locations.items(), key=lambda p: int(p[0]))),
        'events': dict(sorted(events.items(), key=lambda p: int(p[0]))), 'supplementary': supplementary}
target = ROOT / 'public/tmc-de.json'
target.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n')
print(f'{len(locations)} Orte, {len(events)} Ereignisse, {len(supplementary)} Zusatztexte: {target}')
