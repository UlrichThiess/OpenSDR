"""Lokale KW-Statistik. Die externen Originaldateien bleiben im Arbeitsspeicher."""
import argparse
import csv
import io
import re
import zipfile
from pathlib import Path
from urllib.request import urlopen

PUBLIC = Path(__file__).resolve().parents[1] / 'public'
LIMIT = 16 * 1024 * 1024


def read_limited(stream):
    data = stream.read(LIMIT + 1)
    if len(data) > LIMIT:
        raise ValueError('Datei zu gross')
    return data


def get(url, path):
    if path:
        with path.open('rb') as f:
            return read_limited(f)
    with urlopen(url, timeout=25) as f:
        return read_limited(f)


def decode(data):
    for codec in ('utf-8-sig', 'cp932', 'cp1252'):
        try:
            return data.decode(codec)
        except UnicodeDecodeError:
            pass
    return data.decode('latin1')


def minute(value):
    if not re.fullmatch(r'\d{4}', value) or int(value[2:]) > 59:
        return -1
    return int(value[:2]) * 60 + int(value[2:])


def stats(source, items):
    freqs, names, sites, slots = set(), set(), set(), set()
    rows = rejected = 0
    for khz, start, end, name, site, days in items:
        try:
            freq = float(khz)
        except ValueError:
            rejected += 1
            continue
        if not 3000 <= freq < 30000:
            continue
        a, b = minute(start), minute(end)
        if not (0 <= a < 1440 and 0 <= b <= 1440 and a != b and name.strip()):
            rejected += 1
            continue
        rows += 1
        freqs.add(freq)
        names.add(name.strip())
        if site.strip():
            sites.add(site.strip())
        slots.add((freq, a, b, name.strip(), days.strip(), site.strip()))
    if not rows:
        raise ValueError('Keine lesbaren KW-Eintraege')
    print(source, 'Namen', len(names), 'Frequenzen', len(freqs), 'Zeilen', rows,
          'Zeitfenster inkl. Tag und Standortcode', len(slots), 'verworfen', rejected,
          'Standortcodes' if sites else '', len(sites) if sites else '')


def eibi():
    with (PUBLIC / 'eibi.csv').open(encoding='utf-8-sig', newline='') as f:
        rows = csv.reader(f, delimiter=';')
        next(rows)
        stats('EiBi', ((r[0], r[1][:4], r[1][5:], r[4], '', r[2]) for r in rows if len(r) >= 5))


def hfcc(data):
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        schedule = next(n for n in archive.namelist() if n.lower().endswith('all00.txt'))
        with archive.open(schedule) as f:
            lines = read_limited(f).decode('latin1').splitlines()
        stats('HFCC (BRC)', ((r[:5], r[6:10], r[11:15], r[117:120], r[47:50], r[72:79])
             for r in lines if len(r) >= 120 and not r.startswith(';')))
        print('HFCC Begleitdateien', [n for n in archive.namelist() if re.search('licen|readme|notice|copyright', n, re.I)])


def ndxc(data):
    lines = decode(data).splitlines()
    sep = ';' if lines[0].count(';') >= lines[0].count(',') else ','
    rows = list(csv.reader(lines, delimiter=sep))
    print('NDXC CSV Spalten', len(rows[0]), 'Zeilen inkl. Kopf', len(rows))
    print('NDXC verschiedene Werte je Spalte', [len({r[i] for r in rows if len(r) > i}) for i in range(min(len(rows[0]), 10))])
    print('NDXC Namenspruefung', [key for key in ('BBC', 'CRI', 'Radio', 'Voice') if any(len(r) > 4 and key in r[4] for r in rows)])
    if not rows[0][0].strip().replace('.', '').isdigit():
        print('NDXC Kopf', [x[:32] for x in rows.pop(0)[:15]])
    def entries():
        for row in rows:
            if len(row) < 5:
                continue
            r = [x.strip() for x in row]
            m = re.fullmatch(r'(\d{4})\s*-\s*(\d{4})', r[1])
            if m:
                yield r[0], *m.groups(), r[4], '', r[2]
            elif re.fullmatch(r'\d{4}', r[1]) and re.fullmatch(r'\d{4}', r[2]):
                yield r[0], r[1], r[2], r[4], '', r[3]
    stats('NDXC', entries())


def aoki(data):
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        print('Aoki Begleitdateien', [n for n in archive.namelist() if len(n) < 70][:25])
        for member in archive.namelist():
            if not member.lower().endswith(('.txt', '.csv')):
                continue
            with archive.open(member) as f:
                lines = decode(read_limited(f)).splitlines()
            for line in lines:
                if re.search(r'copyright|permissio[n]|redistribu|転載|複製|著作権', line, re.I):
                    print('Aoki Rechtehinweis', line[:120])
            records = [line for line in lines if re.match(r'^\s*\d{3,5}(?:\.\d+)?\s+\d{4}-\d{4}', line)]
            if records:
                print('Aoki', member, 'Datenzeilen', len(records), 'Spaltenmuster',
                      [re.sub(r'\S', 'x', row)[:110] for row in records[:2]])


def main():
    parser = argparse.ArgumentParser(description='Kurzwelle 3 bis unter 30 MHz')
    parser.add_argument('--hfcc', type=Path, help='Lokales ZIP im ITU-Standardformat')
    parser.add_argument('--ndxc', type=Path, help='Lokale sked.csv')
    parser.add_argument('--aoki', type=Path, help='Lokales Aoki-ZIP mit Standortdaten')
    parser.add_argument('--online', action='store_true', help='Fehlende Vergleichsdateien einmalig abrufen')
    args = parser.parse_args()
    eibi()
    for process, url, path in (
        (hfcc, 'https://new.hfcc.org/data/b26/b26allx2.zip', args.hfcc),
        (aoki, 'https://www1.m2.mediacat.ne.jp/binews/us/xz/xzb26.zip', args.aoki),
        (ndxc, 'https://ndxc.info/wordpress/wp-content/uploads/freqdb/sked.csv', args.ndxc),
    ):
        if args.online or path:
            try:
                process(get(url, path))
            except (OSError, ValueError, StopIteration, zipfile.BadZipFile, csv.Error, IndexError) as error:
                print(process.__name__, 'Vergleich nicht verfuegbar', type(error).__name__, str(error)[:140])


if __name__ == '__main__':
    main()
