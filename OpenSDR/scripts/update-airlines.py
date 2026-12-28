"""Lokale ICAO-Tabelle aus SDRangel und Open Travel Data, Quellen siehe THIRD_PARTY_NOTICES.md."""
import argparse
import csv
import json
import re
import unicodedata
from collections import defaultdict
from datetime import date
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("sdrangel", type=Path, help="sdrbase/util/airlines.cpp")
parser.add_argument("optd", type=Path, help="optd_airline_best_known_so_far.csv")
parser.add_argument("--date", type=date.fromisoformat, default=date.today())
args = parser.parse_args()
wiki, current = defaultdict(set), defaultdict(set)
past = set()
regions = json.loads(Path(__file__).with_name("airline-regions.json").read_text(encoding="utf-8"))
countries = defaultdict(set)
aliases = defaultdict(set)


def name_key(name):
    value = unicodedata.normalize("NFKD", name.casefold())
    value = "".join(c for c in value if c.isalnum())
    for suffix in ("airlines", "airways", "limited", "gmbh", "inc"):
        if value.endswith(suffix) and len(value) >= len(suffix) + 4:
            return value[:-len(suffix)]
    return value


# Abweichende Kurz- und Langnamen. Beide Namen binden, damit eine spaetere
# Neuvergabe desselben ICAO-Kuerzels kein fremdes Land uebernimmt.
for code, short, full in [
    ("CFG", "Condor", "Condor Flugdienst"), ("EZY", "easyJet", "easyJet UK"),
    ("TAP", "TAP Air Portugal", "TAP Portugal"), ("TUI", "TUIfly", "TUI fly Deutschland"),
    ("TRA", "Transavia Airlines", "Transavia Holland"), ("ELY", "El Al", "El Al Israel Airlines"),
    ("THA", "Thai Airways", "Thai Airways International"), ("RYS", "Buzz", "Buzz (Ryanair)"),
]:
    aliases[code, name_key(short)].add(name_key(full))


for line in args.sdrangel.read_text(encoding="utf-8-sig").splitlines():
    match = re.fullmatch(r'    "([A-Z]{3})", "([^"]+)", "[^"]*", "([^"]*)",', line)
    if match:
        code, name, country = (v.strip() for v in match.groups())
        wiki[code].add(name)
        if country in regions:
            countries[code, name_key(name)].add(regions[country])

with args.optd.open(encoding="utf-8-sig", newline="") as src:
    for row in csv.DictReader(src, delimiter="^", quoting=csv.QUOTE_NONE):
        code, iata = row["3char_code"].strip(), row["2char_code"].strip()
        if not re.fullmatch("[A-Z]{3}", code):
            continue
        if row["validity_to"] and row["validity_to"] < args.date.isoformat():
            past.add(code)
            continue
        if row["validity_from"] and row["validity_from"] > args.date.isoformat():
            continue
        name = row["name"].strip()
        current[code].add((iata if re.fullmatch("[A-Z0-9]{2}", iata) else "", name))
        for alt in row["alt_names"].split("="):
            parts = alt.split("|")
            if len(parts) >= 2 and parts[0] == "en" and len(parts[1]) >= 4:
                aliases[code, name_key(name)].add(name_key(parts[1]))

# Bei Neuzuteilung hat die gueltige OPTD-Zeile Vorrang. Keine automatische
# Zuordnung bei mehrdeutigen oder ausdruecklich ausgelaufenen Kennungen.
table = {}
for code in sorted(set(wiki) | set(current)):
    entries = current.get(code)
    if entries and len(entries) == 1:
        table[code] = next(iter(entries))
    elif not entries and code not in past and len(wiki[code]) == 1:
        table[code] = ("", next(iter(wiki[code])))
# Nur das Land des passenden Betreibers verwenden. Der Zulassungsstaat
# eines einzelnen Flugzeugs kann von diesem Land abweichen.
for code, (iata, name) in table.items():
    key = name_key(name)
    names = {key} | aliases.get((code, key), set())
    matches = {region for n in names for region in countries.get((code, n), ())}
    table[code] = (iata, name, next(iter(matches)) if len(matches) == 1 else "")
if len(table) < 5000 or table.get("DLH") != ("LH", "Lufthansa", "DE"):
    raise ValueError("Unvollstaendige Eingabedateien oder geaendertes Datenformat")
target = Path(__file__).resolve().parents[1] / "src/adsb/airlines.json"
lines = [json.dumps(code) + ":" + json.dumps(row, ensure_ascii=False) for code, row in table.items()]
target.write_text("{\n" + ",\n".join(lines) + "\n}\n", encoding="utf-8")
print(len(table), "ICAO,", sum(bool(row[0]) for row in table.values()), "mit IATA,",
      sum(bool(row[2]) for row in table.values()), "mit Land")
