"""IALA-Tabelle April 2024 (DOCX) in den LF-Katalog uebernehmen, siehe BANDPLAN.md."""
import json
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from zipfile import ZipFile

# Die Laenderbezeichnungen entsprechen der Schreibweise in der Tabelle.
countries = {
    'BANGLADESH': 'BD', 'BRAZIL': 'BR', 'BULGARIA': 'BG', 'CHINA': 'CN',
    'HONG KONG': 'HK', 'CZECH': 'CZ', 'DENMARK / FAROE ISLANDS': 'DK', 'EGYPT': 'EG',
    'ESTONIA': 'EE', 'FINLAND': 'FI', 'GERMANY': 'DE', 'ICELAND': 'IS',
    'INDIA': 'IN', 'R.O.KOREA': 'KR', 'MALYSIA': 'MY', 'NETHERLANDS': 'NL',
    'OMAN': 'OM', 'POLAND': 'PL', 'ROMANIA': 'RO', 'RUSSIA': 'RU', 'SERBIA': 'RS',
    'SINGAPORE': 'SG', 'SPAIN': 'ES', 'SWEDEN': 'SE', 'UKRAINE': 'UA', 'VIETNAM': 'VN'
}
# Zwischenzeitlich eingestellte Dienste, trotz aelterer positiver Meldung.
closed = {'NORWAY', 'CANADA', 'PORTUGAL', 'PUERTO RICO'}
names = {
    'SåoMarcos': 'São Marcos', 'Såo Tomé': 'São Tomé', 'RasGharib': 'Ras Gharib',
    'Blavandshuk': 'Blåvandshuk', 'Thorshavn': 'Tórshavn', 'Nynashamn': 'Nynäshamn',
    'Otterbacken': 'Otterbäcken', 'VlielandPhare': 'Vlieland', 'KrasnyPartizan': 'Krasny Partizan',
    'PulauSatumu(Raffles)': 'Pulau Satumu (Raffles)', 'Dolphin’s NoseVishakhapatnam': 'Dolphin’s Nose',
    'TruongSa': 'Truong Sa', 'MongCai': 'Mong Cai', 'PhuQuoc': 'Phu Quoc', 'DaNang': 'Da Nang',
    'NgheAn': 'Nghe An', 'CamRanh': 'Cam Ranh', 'DoSon': 'Do Son', 'VungTau': 'Vung Tau',
    'QuangNam': 'Quang Nam'
}


def angle(text, direction):
    parts = re.findall(r'\d+(?:\.\d+)?', text)
    if len(parts[0]) > 3:
        parts[:1] = [parts[0][:-2], parts[0][-2:]]
    d, m, s = (float(p) for p in (parts + [0])[:3])
    if not (0 <= m < 60 and 0 <= s < 60):
        return None
    return round((d + m/60 + s/3600) * (-1 if direction in 'SW' else 1), 5)


def parse(doc):
    for table in doc.findall('.//{*}tbl'):
        rows = [[' '.join(''.join(n.text or '' for n in cell.iterfind('.//{*}t')).split())
                 for cell in row.findall('./{*}tc')] for row in table.findall('./{*}tr')]
        if len(rows) < 4 or not rows[0][1].startswith('Country:'):
            continue
        country = rows[0][1].split(':', 1)[1].strip()
        if country in closed:
            continue
        for fields in rows[3:]:
            name, _, ident, position, _, _, status, _, _, frequency, rate, _ = fields
            if status.lower() not in ('yes', 'operational', 'test', 'test / preliminary', 'on trial'):
                continue
            if not re.fullmatch(r'\d+(?:[.,]\d+)?', frequency):
                continue
            hz = round(1000 * float(frequency.replace(',', '.')))
            if not 283500 <= hz <= 300000:
                continue
            if country.startswith('ARABIAN GULF'):
                code = {'140': 'BH', '141': 'KW', '142': 'AE'}[ident]
            else:
                code = 'FO' if name == 'Thorshavn' else countries[country]
            lat, ns, lon, ew, _ = re.split('([NSEW])', position)
            coords = [angle(lat, ns), angle(lon, ew)]
            # Widerspruechliche bzw. unvollstaendige Positionen nicht auf die Karte setzen.
            if None in coords or name in ('Bintulu', 'Dayawan', 'Agigea'):
                coords = [None, None]
            station_id = ident if re.fullmatch(r'\d{1,3}', ident) else ''
            yield [hz, code, names.get(name, name), station_id, int(rate or 0), *coords,
                   status.lower() not in ('yes', 'operational')]


if __name__ == '__main__':
    with ZipFile(sys.argv[1]) as archive:
        rows = sorted(parse(ET.fromstring(archive.read('word/document.xml'))))
    if not rows:
        raise ValueError('Keine LF-DGNSS-Eintraege gefunden.')
    target = Path(__file__).resolve().parents[1] / 'src' / 'dgnss-lf.json'
    target.write_text('[\n' + ',\n'.join('  '+json.dumps(row, ensure_ascii=False) for row in rows) + '\n]\n', encoding='utf8')
    print(len(rows), 'LF-DGNSS')
