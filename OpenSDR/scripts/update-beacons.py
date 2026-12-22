"""Aufruf: python3 scripts/update-beacons.py QUELLORDNER (lxml, pdfplumber, xlrd).

Dateinamen und Bezugsquellen siehe THIRD_PARTY_NOTICES.md. Keine Netzabfragen
beim Bauen. Nur Fakten ueber Funkstellen aus den lokalen Verzeichnissen lesen.
"""
import csv
import json
import re
import sys
from collections import Counter, defaultdict
from datetime import datetime, timezone
from html import unescape
from pathlib import Path

import pdfplumber
import xlrd
from lxml import html

root = Path(sys.argv[1])
output = Path(__file__).resolve().parents[1] / 'public/beacons.json'
grid_re = re.compile(r'[A-R]{2}\d{2}(?:[A-X]{2}(?:\d{2})?)?')
ibp = [14100000, 18110000, 21150000, 24930000, 28200000]
catalog = defaultdict(list)
inactive = set()


def grid(value):
    return str(value).strip().upper().replace('Ø', '0')[:8]


def add(hz, call, locator, source, mode='', place='', slot=None, off=None):
    call = call.strip().upper().replace('Ø', '0').removesuffix('/B')
    locator = grid(locator)
    hz = round(hz)
    if not grid_re.fullmatch(locator):
        locator = ''
    if not 100000 <= hz <= 250000000000 or not re.fullmatch(r'[A-Z0-9/]{3,18}', call):
        return
    if not re.search('[A-Z]', call) or not re.search('[0-9]', call):
        return
    if hz in ibp and source != 'NCDXF':
        return
    if (hz, call) in {(7038500, 'OK0EU'), (7039400, 'OK0EPB')}:
        return  # Stehen mit Senderstandorten im EiBi-Zeitplan.
    # Abweichende Rundung und kleine Frequenzkorrekturen am selben Standort.
    for row in catalog[call]:
        if abs(row[0] - hz) > (100 if hz < 30000000 else 1000):
            continue
        if row[2] and locator and row[2][:4] != locator[:4] and row[0] != hz:
            continue
        if call == 'OK0EU' and row[2] != locator:
            continue
        if len(locator) > len(row[2]) and locator.startswith(row[2]):
            row[2] = locator
        if source == 'IARU HF' and row[3] == 'G0LGS' and row[0] % 100 == 0 and hz % 100:
            row[0], row[3] = hz, source
        row[4] = row[4] or mode
        row[5] = row[5] or place
        return
    catalog[call].append([hz, call, locator, source, mode, place, slot, off])


def lines(name):
    with pdfplumber.open(root / name) as doc:
        for page in doc.pages:
            yield from page.extract_text().splitlines()


def records(name):
    for row in html.parse(str(root / name)).xpath('//tr'):
        yield [td.text_content().strip() for td in row.xpath('./td')]


# Der Status ist eine datierte Momentaufnahme, kein Echtzeitnachweis.
schedule = {r[0]: r for r in records('ibp-schedule.htm') if len(r) == 10 and re.fullmatch(r'\d\d:\d\d', r[3])}
stamp = datetime.fromtimestamp((root / 'ibp-schedule.htm').stat().st_mtime, timezone.utc).date().isoformat()
for cells in records('ibp.htm'):
    if len(cells) < 5 or not cells[0].isdigit():
        continue
    index, country, call, city, locator = cells[:5]
    row = schedule[call]
    for i, freq in enumerate(ibp):
        minute, second = map(int, row[i + 3].split(':'))
        slot = minute*60 + second
        if slot != (int(index) - 1 + i) % 18 * 10:
            raise ValueError('IBP-Sendeplan pruefen: ' + call)
        add(freq, call, locator, 'NCDXF', 'CW', city + ', ' + country, slot,
            stamp if row[-1].startswith('OFF') else None)

for i, locator in enumerate(['JO60EF', 'JO60TP', 'JO70GM', 'JN79GX', 'JN69SD']):
    add(3594492 + i * 4, 'OK0EU', locator, 'RSGB', 'CW')
def hf(line, source):
    line = re.sub(r'^(\d+),(\d+)', r'\1.\2', line)
    # Der 10-m-Eintrag IW3SGT hat bei der RSGB einen Druckfehler.
    # IARU HF nennt 28322,36 kHz. Die G0LGS-Liste bestaetigt das Band.
    # 26249,80 kHz (W4CJB) ist ausserhalb der Amateurfunkbaender.
    # Der Eintrag auf 28249,80 kHz steht bereits bei G0LGS.
    if '38322.36IW3SGT' in line or '26249.80 W4CJB' in line:
        return
    line = re.sub(r'^(\d{4,5}\.\d+)(?=[A-Z])', r'\1 ', line)
    line = re.sub(r'^(\d{5})[V)] ', r'\1 ', line)
    m = re.match(r'^(\d{3,5}(?:\.\d+)?)\s+([A-Z0-9/]{3,18})\s+(.*)', line)
    if not m or re.search(r'\b(?:Planned|T?QRT|Closed|Off air|T?NonOp|UC)\b', line, re.I):
        return
    freq, call, detail = m.groups()
    loc = grid_re.search(detail.upper())
    mode = re.search(r'\b(QRSS\d*|WSPR|A1A?|F1A?|CW|FT8|PI4|MT63|JT9A)\b', detail)
    hz = round(float(freq)*1000)
    if source == 'IARU HF' and any(100 < abs(row[0] - hz) <= 1000 for row in catalog.get(call, [])):
        return
    if 100000 <= hz <= 29700000 and (call, hz) not in inactive:
        add(hz, call, loc[0] if loc else '', source, mode[0] if mode else '')

for line in lines('rsgb.pdf'):
    hf(line, 'RSGB')

for line in lines('wia.pdf'):
    m = re.match(r'^(\d+\.\d+) (VK\w+) (.+?) ([A-R]{2}\d\d\w*) ([OLXP])\b', line)
    if not m:
        continue
    freq, call, place, loc, status = m.groups()
    if status in 'OL':
        mode = re.search(r'\b(CW|FM|FSK|PI4|WSPR)\b', line)
        add(float(freq)*1e6, call, loc, 'WIA', mode[0] if mode else '', place)
    else:
        inactive.add((call, round(float(freq)*1e6)))

for line in lines('nz.pdf'):
    m = re.search(r'(\d+\.\d+) (ZL\w+) (.*?) ([A-R]{2}\d\d[A-X]{2}) .*\bOn\b', line, re.I)
    if m:
        freq, call, place, loc = m.groups()
        mode = re.search(r'\b(WSPR|CW|FT8|PI4|JT4[A-Z]?)\b', line)
        add(float(freq)*1e6, call, loc, 'NZART', mode[0] if mode else '', place)

with (root / 'iaru.csv').open(encoding='utf-8-sig') as file:
    for row in csv.DictReader(file):
        if row['Status'] == 'QRV':
            city = row['Location']
            add(float(row['Frequency_MHz'])*1e6, row['Callsign'], row['Locator'], 'IARU GIS', '',
                '' if city == 'Custom Beacon' else city)

sheet = xlrd.open_workbook(str(root / 'iaru.xls')).sheets()[0]
for i in range(1, sheet.nrows):
    cells = sheet.row_values(i)
    if cells[19] in ('Operational', 'Unknown'):
        add(float(cells[2])*1000, cells[1], cells[3], 'IARU R1', str(cells[16] if cells[17] in ('N', 'Y', '') else cells[17]), cells[6])

for file in sorted(root.glob('g*.kml')):
    for chunk in file.read_text(errors='replace').split('<Placemark>')[1:]:
        data = dict(re.findall(r'<b>([^<>]+)</b>:</td><td>([^<]*)', chunk))
        if 'Frequency' not in data:
            continue
        call = re.search('<name>(.*?)</name>', chunk)[1].strip()
        hz = round(float(data['Frequency'].split()[0].replace(',', ''))*1e6)
        if data.get('Status') in ('NonOp', 'TNonOp', 'Planned', 'QRT', 'Maint'):
            inactive.add((call, hz))
        if (call, hz) not in inactive:
            place = unescape(data.get('Location', '')).strip()
            add(hz, call, data.get('Locator', ''), 'G0LGS', '', place if '�' not in place and place not in ('Unk', '?', 'Unknown') else '')

for line in lines('hf.pdf'):
    hf(line, 'IARU HF')

# WZ1V: drei Sachspalten ohne Kommentare, stillgelegte und geplante Stationen.
for line in (root / 'us.tsv').read_text().splitlines():
    freq, call, loc = line.split()
    add(float(freq)*1e6, call, loc, 'WZ1V')

for cells in records('tud.htm'):
    if len(cells) >= 10 and re.fullmatch(r'\d+\.\d+', cells[0]) and cells[9] >= '2023-01-01':
        hz = round(float(cells[0])*1e6)
        if (cells[1], hz) not in inactive:
            add(hz, cells[1], cells[2], 'DL0TUD')

rows = sorted(row for group in catalog.values() for row in group)
if len(rows) < 2000 or sum(row[3] == 'NCDXF' for row in rows) != 90:
    raise ValueError('Unvollstaendige Quelldaten')
for row in rows:
    while not row[-1] and row[-1] != 0:
        row.pop()
print(len(rows), len(catalog), Counter(row[3] for row in rows))
print(len([row for row in rows if row[0] <= 1766000000]), 'im Abstimmbereich')
output.write_text('[\n' + ',\n'.join(json.dumps(row, ensure_ascii=False, separators=(',', ':')) for row in rows) + '\n]\n')
