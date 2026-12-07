#!/usr/bin/env python3
"""Lokale ISO-14819-DAT-Archive konvertieren; keine Downloads oder Lizenzannahmen."""
import argparse
import csv
import hashlib
import io
import json
from pathlib import Path
import zipfile
from tmc_regions import add_regions


def convert(archive, country, table=None, directory='', encoding='utf-8-sig', language=None, region_type=7):
    with zipfile.ZipFile(io.BytesIO(archive)) as z:
        def dat(name, required=False):
            paths = [p for p in z.namelist() if Path(p).name.upper() == name + '.DAT'
                     and (not directory or str(Path(p).parent) == directory.rstrip('/'))]
            if not paths and not required:
                return []
            if len(paths) != 1:
                raise ValueError(f'{name}.DAT fehlt oder ist mehrdeutig; --directory angeben.')
            return list(csv.DictReader(io.StringIO(z.read(paths[0]).decode(encoding)), delimiter=';'))

        datasets = dat('LOCATIONDATASETS', True)
        if table is not None:
            datasets = [row for row in datasets if int(row['TABCD']) == table]
        if len(datasets) != 1:
            raise ValueError('Datensatz mehrdeutig; --table und gegebenenfalls --directory angeben.')
        dataset = datasets[0]
        cid, table = dataset['CID'], int(dataset['TABCD'])
        countries = [row for row in dat('COUNTRIES', True) if row['CID'] == cid]
        if len(countries) != 1:
            raise ValueError('COUNTRIES.DAT muss genau einen passenden Laendereintrag enthalten.')
        ecc = int(countries[0]['ECC'], 16)
        code = int(countries[0]['CCD'], 16)
        if not (0 < table < 64 and 0 < ecc < 256 and 0 < code < 16):
            raise ValueError('Ungueltige ECC, Laenderkennung oder Tabelle.')

        def rows(name, required=False):
            return [r for r in dat(name, required) if r.get('CID') == cid and int(r.get('TABCD') or table) == table]

        names = {}
        for row in rows('NAMES', True):
            if language is not None and row.get('LID') != language:
                continue
            if row['NID'] in names and names[row['NID']] != row['NAME'].strip():
                raise ValueError('Mehrsprachige Namen sind mehrdeutig; --language angeben.')
            names[row['NID']] = row['NAME'].strip()
        if not names:
            raise ValueError('Keine passenden Namen gefunden.')
        roads = {r['LCD']: r for r in rows('ROADS') + rows('SEGMENTS')}
        offsets = {r['LCD']: r for r in rows('POFFSETS') + rows('SOFFSETS')}

        def road_for(row):
            seen = set()
            while row and row['LCD'] not in seen:
                seen.add(row['LCD'])
                if row.get('ROADNUMBER'):
                    return row['ROADNUMBER'].strip()
                row = roads.get(row.get('ROA_LCD') or row.get('SEG_LCD'))
            return ''

        locations = {}
        location_rows = rows('POINTS', True) + list(roads.values()) + rows('ADMINISTRATIVEAREA') + rows('OTHERAREAS')
        for row in location_rows:
            code_text = row['LCD']
            if not 0 < int(code_text) < 0xfc00 or code_text in locations:
                raise ValueError(f'Ungueltiger oder doppelter Ortscode {code_text}.')
            name = names.get(row.get('N1ID') or row.get('NID'), '')
            second = names.get(row.get('N2ID'), '')
            if second and second != name:
                name = ' – '.join(filter(None, [name, second]))
            offset = offsets.get(code_text, {})
            locations[code_text] = [name or names.get(row.get('RNID'), ''), road_for(row),
                                    int(offset.get('NEG_OFF_LCD') or 0), int(offset.get('POS_OFF_LCD') or 0)]
        if not locations:
            raise ValueError('Keine Orte im ausgewaehlten Datensatz.')
        regions = add_regions(locations, location_rows, names, region_type)
        return {'country': country, 'ecc': ecc, 'countryCodes': [code], 'table': table,
                'version': dataset['VERSION'], 'sha256': hashlib.sha256(archive).hexdigest(),
                'regions': regions, 'regionType': region_type,
                'locations': dict(sorted(locations.items(), key=lambda pair: int(pair[0])))}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path)
    parser.add_argument('--country', required=True, help='ISO-3166-Code, z.B. FR')
    parser.add_argument('--table', type=int)
    parser.add_argument('--directory', default='')
    parser.add_argument('--encoding', default='utf-8-sig')
    parser.add_argument('--language', help='LID aus NAMES.DAT')
    parser.add_argument('--region-type', type=int, default=7, help='Gebietstyp fuer den Regionalfilter (Standard A7)')
    parser.add_argument('--source', required=True, help='Originalquelle des Dateninhabers')
    parser.add_argument('--license', required=True, help='Gepruefte Lizenz/Weitergabebedingungen')
    parser.add_argument('--attribution', required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    if len(args.country) != 2 or not args.country.isascii() or not args.country.isalpha():
        parser.error('--country muss aus zwei Buchstaben bestehen.')
    try:
        data = convert(args.archive.read_bytes(), args.country.upper(), args.table, args.directory, args.encoding, args.language, args.region_type)
        data.update(source=args.source, license=args.license, attribution=args.attribution)
        args.output.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    except (ValueError, KeyError, OSError, zipfile.BadZipFile) as error:
        parser.exit(1, str(error) + '\n')
    print(f'{len(data["locations"])} Orte: {args.output}')


if __name__ == '__main__':
    main()
