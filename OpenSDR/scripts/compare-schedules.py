"""Lokale KW-Statistik. Die externen Originaldateien bleiben im Arbeitsspeicher."""
import argparse
import csv
import io
import json
from datetime import datetime, timezone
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
    freqs, names, sites = set(), set(), set()
    rows = rejected = 0
    for khz, start, end, name, site in items:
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
    if not rows:
        raise ValueError('Keine lesbaren KW-Eintraege')
    return {
        'source': source, 'names': len(names), 'frequencies': len(freqs),
        'rows': rows, 'rejected': rejected,
        'siteCodes': len(sites) or None,
    }, freqs


def eibi():
    with (PUBLIC / 'eibi.csv').open(encoding='utf-8-sig', newline='') as f:
        rows = csv.reader(f, delimiter=';')
        next(rows)
        return stats('EiBi', ((r[0], r[1][:4], r[1][5:], r[4], '') for r in rows if len(r) >= 5))


def hfcc(data):
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        schedule = next(n for n in archive.namelist() if n.lower().endswith('all00.txt'))
        with archive.open(schedule) as f:
            lines = read_limited(f).decode('latin1').splitlines()
        return stats('HFCC (BRC)', ((r[:5], r[6:10], r[11:15], r[117:120], r[47:50])
             for r in lines if len(r) >= 120 and not r.startswith(';')))


def ndxc(data):
    lines = decode(data).splitlines()
    sep = ';' if lines[0].count(';') >= lines[0].count(',') else ','
    rows = list(csv.reader(lines, delimiter=sep))
    if not rows[0][0].strip().replace('.', '').isdigit():
        rows.pop(0)

    def entries():
        for row in rows:
            if len(row) < 5:
                continue
            r = [x.strip() for x in row]
            m = re.fullmatch(r'(\d{4})\s*-\s*(\d{4})', r[1])
            if m:
                yield r[0], *m.groups(), r[4], ''
            elif re.fullmatch(r'\d{4}', r[1]) and re.fullmatch(r'\d{4}', r[2]):
                yield r[0], r[1], r[2], r[4], ''

    return stats('Aoki / NDXC (CSV)', entries())


def main():
    parser = argparse.ArgumentParser(description='Kurzwelle 3 bis unter 30 MHz')
    parser.add_argument('--hfcc', type=Path, help='Lokales ZIP im ITU-Standardformat')
    parser.add_argument('--ndxc', type=Path, help='Lokale sked.csv')
    parser.add_argument('--online', action='store_true', help='Fehlende Vergleichsdateien einmalig abrufen')
    parser.add_argument('--save', action='store_true', help='Nur die vollstaendige Statistik in public/shortwave ablegen')
    args = parser.parse_args()
    base, freqs = eibi()
    result = {'date': datetime.now(timezone.utc).date().isoformat(),
              'minKHz': 3000, 'maxKHzExclusive': 30000,
              'eibiSnapshot': json.loads((PUBLIC / 'eibi-meta.json').read_text(encoding='utf-8')),
              'sources': [base]}
    season = result['eibiSnapshot']['season'].lower()
    if not re.fullmatch('[ab][0-9]{2}', season):
        parser.error('Unbekannte EiBi-Saison')
    additional = set()
    for process, url, path in (
        (hfcc, f'https://new.hfcc.org/data/{season}/{season}allx2.zip', args.hfcc),
        (ndxc, 'https://ndxc.info/wordpress/wp-content/uploads/freqdb/sked.csv', args.ndxc),
    ):
        if args.online or path:
            try:
                summary, other = process(get(url, path))
                summary['additionalFrequenciesVsEiBi'] = len(other - freqs)
                additional.update(other - freqs)
                result['sources'].append(summary)
            except (OSError, ValueError, StopIteration, zipfile.BadZipFile, csv.Error, IndexError) as error:
                print(process.__name__, 'Vergleich nicht verfuegbar', type(error).__name__, str(error)[:140])

    if len(result['sources']) == 3:
        result['additionalDistinctFrequenciesVsEiBi'] = len(additional)
    report = json.dumps(result, indent=2, ensure_ascii=False)
    print(report)
    if args.save:
        if len(result['sources']) != 3:
            parser.error('Unvollstaendiger Vergleich, vorhandene Statistik bleibt erhalten.')
        out = PUBLIC / 'shortwave' / 'comparison.json'
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(report + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
