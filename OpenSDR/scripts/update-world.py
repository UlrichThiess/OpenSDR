"""Exporte in einem lokalen Ordner verarbeiten. Keine Kontodaten oder privaten Dateien einlesen."""
import csv
import json
import re
import sys
from pathlib import Path
from html import unescape

src = Path(sys.argv[1])
public = Path(__file__).resolve().parents[1] / 'public'


def table(file):
    with (src / file).open(encoding='utf-8-sig', newline='') as stream:
        yield from csv.DictReader(stream)


def geodata(row):
    return [row['iso_country'], round(float(row['latitude_deg']), 5), round(float(row['longitude_deg']), 5)]


def aviation():
    # Den Flugplatz nur einmal pro Kennung speichern, nicht pro Dienst.
    airports = {a['ident']: a for a in table('airports.csv') if a['type'] != 'closed'}
    places, air, aids = {}, {}, []
    for row in table('airport-frequencies.csv'):
        ident = row['airport_ident']
        a = airports.get(ident)
        if not a:
            continue
        khz = float(row['frequency_mhz']) * 1000
        channel = round(khz)
        if 118000 <= khz < 137000:
            if abs(channel - khz) > .001 or channel % 25 not in (0, 5, 10, 15):
                continue
        elif not 225000 <= khz < 400000:
            continue
        name = a['name']
        if a['municipality'] and a['municipality'] not in name:
            name += ' · ' + a['municipality']
        places[ident] = [name, *geodata(a), a['iata_code']]
        key = (channel, ident, row['type'])
        detail = row['description'].strip()
        if detail and detail != row['type']:
            air.setdefault(key, set()).add(detail)
        else:
            air.setdefault(key, set())
    # Bestehende EU-Dienste ergaenzen, wenn sie im Export fehlen.
    profiles = json.loads((public / 'radio-dial-eu.json').read_text())
    profiles['DE'] = json.loads((public / 'radio-dial-de.json').read_text())
    for country, profile in profiles.items():
        for channel, ident, place, kind, *coords in profile.get('air', []):
            if ident in places or ident in airports:
                if ident not in places:
                    places[ident] = [place, *geodata(airports[ident]), '']
                air.setdefault((channel, ident, kind), set())
    for a in table('navaids.csv'):
        kind = a['type']
        freq = float(a['frequency_khz'] or 0)
        if (kind in ('NDB', 'NDB-DME') and 100 <= freq <= 1750 or
                kind in ('VOR', 'VOR-DME', 'VORTAC') and 108000 <= freq < 118000):
            aids.append([round(freq*1000), a['ident'], kind, a['name'], *geodata(a)])
    return places, [[*k, ' / '.join(sorted(v))] for k, v in sorted(air.items())], sorted(aids)


def satellites():
    sats = {r['sat_id']: r for r in json.loads((src / 'satellites.json').read_text())
            if r['status'] == 'in orbit'}
    for t in json.loads((src / 'transmitters.json').read_text()):
        sat = sats.get(t['sat_id'])
        low = t.get('downlink_low') or 0
        high = t.get('downlink_high') or low
        if not sat or not t['alive'] or t['status'] != 'active' or not 100000 <= low <= 1766000000:
            continue
        yield [low, high if high > low else 0, sat['name'], sat.get('norad_cat_id'), t['mode'] or '',
               t['description'], t.get('baud'), sat.get('names') or '', sat.get('countries') or '']


def wgs84(east, north):
    # swisstopo, Naeherungsformel LV95 -> WGS84.
    y, x = (east - 2600000)/1e6, (north - 1200000)/1e6
    lat = 16.9023892 + 3.238272*x - .270978*y*y - .002528*x*x - .0447*y*y*x - .014*x**3
    lon = 2.6779094 + 4.728982*y + .791484*y*x + .1306*y*x*x - .0436*y**3
    return [round(a*100/36, 5) for a in [lat, lon]]


def swiss():
    for item in json.loads((src / 'bakom.json').read_text())['features']:
        p = item['properties']
        pos = wgs84(*item['geometry']['coordinates'])
        for service, program, freq in zip(*(p[k].split(',') for k in ('service', 'program', 'freqchan')), strict=True):
            if program.strip('? '):
                yield (service, freq, ' '.join(program.split()), p['name'], *pos)


def drm():
    page = (src / 'drm.html').read_text()
    raw = re.search(r'id="drm-sw-data"[^>]*>(.*?)</script>', page, re.S)[1]
    for entry in json.loads(raw)['records']:
        if entry['confidence'] != 'confirmed':
            continue
        times, name, khz, days, language, _, site, *_ = entry['values']
        days = {'Daily':'', 'Sun-Fri':'123457', 'Tue & Thu':'24', 'Occasionally':'irr'}[days]
        for slot in times.split():
            yield [int(khz), name, site, slot, days, language]
    for city, region, khz in re.findall(r'class="in-city">([^<]+)</span><span class="in-state">([^<]+)</span></td><td>(\d+) kHz', page):
        yield [int(khz), 'Akashvani · ' + unescape(city), unescape(city + ', ' + region), '', '', '']


# NOAA/NWS Worldwide Marine Radiofacsimile Broadcast Schedules, 07.03.2025.
# Zugewiesene Frequenzen und ggf. UTC-Betriebsfenster, keine einzelnen Bildzeiten.
fax = [
    ('JP','Tokyo','JMH','3622.5'), ('JP','Tokyo','JMH2','7795'), ('JP','Tokyo','JMH4','13988.5'),
    ('JP','Kagoshima','JFX','4274 8658 13074 16907.5 22559.6'),
    ('JP','Kyodo News Japan/Singapore','JJC','16971'), ('RU','Pevek','UGS','148'),
    ('RU','Sankt Petersburg','UGC','2640'),
    ('KR','Seoul','HLL2','3585/1200-0000 5857.5 7433.5 9165 13570/0000-1200'),
    ('TH','Bangkok','HSW64','7395'), ('CN','Guangzhou','XSQ','4199.75 8412.5 12629.25 16826.25'),
    ('CL','Valparaíso','CBV','4228 8677 17146.4'), ('CL','Punta Arenas','CBM','4322 8696'),
    ('CA','Iqaluit','VCO','4416/2200-2331 6915.1/1121-1741'),
    ('US','Kodiak','NOJ','2054 4298 8459 12412.5'),
    ('US','Point Reyes','NMC','4346/0140-1608 8682 12786 17151.2 22527/1840-2356'),
    ('US','New Orleans','NMG','4317.9 8503.9 12789.9 17146.4/1200-2045'),
    ('US','Boston','NMF','4235/0230-1039 6340.5 9110 12750/1400-2239'),
    ('AU','Charleville','VMC','2628/0900-1900 5100 11030 13920 20469/1900-0900'),
    ('AU','Wiluna','VMW','5755/1100-2100 7535 10555 15615 18060/2100-1100'),
    ('US','Honolulu','KVM70','9982.5/0519-1556 11090 16135/1719-0356'),
    ('GR','Athens','SVJ4','4481 8105'), ('RU','Murmansk','RBW','5336 6445.5 7908.8/1900-0600 10130/0600-1900'),
    ('DE','Hamburg/Pinneberg','DDH3','3855'), ('DE','Hamburg/Pinneberg','DDK3','7880'),
    ('DE','Hamburg/Pinneberg','DDK6','13882.5'), ('GB','Northwood','GYA','2618.5/2200-0500 4610 8040 11086.5/0600-2000')
]


def weather_radio():
    # Nur die oeffentliche Datentabelle lesen, niemals Javascript ausfuehren.
    text = (src / 'ccl-data.js').read_text(encoding='utf-8-sig')
    entries, _ = json.JSONDecoder().raw_decode(text[text.index('['):])
    for item in entries:
        if not item['callsign'] or not item['freq']:
            continue
        khz = round(float(item['freq'])*1000)
        if khz not in range(162400, 162551, 25):
            raise ValueError(item['callsign'])
        yield [khz, item['callsign'], item['sitename'], item['sitestate'], item['siteloc'],
               float(item['lat']), float(item['lon']), int(item['power'] or 0)]


def aoki():
    # Nur die fehlenden Frequenzen im KW-Vergleich (keine komplette Fremdliste).
    with (public / 'eibi.csv').open(encoding='utf-8-sig', newline='') as stream:
        base = {float(row[0]) for row in list(csv.reader(stream, delimiter=';'))[1:] if row and row[0]}
    base.update(row[0] for row in json.loads((public / 'shortwave/hfcc.json').read_text())['additions'])
    with (src / 'sked.csv').open(encoding='utf-8-sig', newline='') as stream:
        for row in csv.reader(stream, delimiter=';'):
            if len(row) < 6:
                continue
            khz, slot, days, itu, name, lang = row[:6]
            if 3000 <= float(khz) < 30000 and float(khz) not in base:
                yield [float(khz), slot, days, itu, name, lang]


places, air, aids = aviation()
data = dict(places=places, air=air, aids=aids, sat=list(satellites()), swiss=sorted(set(swiss())),
            drm=list(drm()), fax=fax, nwr=sorted(weather_radio()), gaps=list(aoki()))
for key, minimum in dict(places=1000, air=15000, aids=6000, sat=500, swiss=500, drm=15, nwr=800, gaps=1).items():
    if len(data[key]) < minimum:
        raise ValueError(key)
print({k:len(v) for k,v in data.items()})
(public / 'world-stations.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n')
