"""Lokale ICAO-Tabelle aus SDRangel und Open Travel Data, Quellen siehe THIRD_PARTY_NOTICES.md."""
import argparse
import csv
import json
import re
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

for line in args.sdrangel.read_text(encoding="utf-8-sig").splitlines():
    match = re.fullmatch(r'    "([A-Z]{3})", "([^"]+)", "[^"]*", "[^"]*",', line)
    if match:
        wiki[match[1]].add(match[2].strip())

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
        current[code].add((iata if re.fullmatch("[A-Z0-9]{2}", iata) else "", row["name"].strip()))

# Bei Neuzuteilung hat die gueltige OPTD-Zeile Vorrang. Keine automatische
# Zuordnung bei mehrdeutigen oder ausdruecklich ausgelaufenen Kennungen.
table = {}
for code in sorted(set(wiki) | set(current)):
    entries = current.get(code)
    if entries and len(entries) == 1:
        table[code] = next(iter(entries))
    elif not entries and code not in past and len(wiki[code]) == 1:
        table[code] = ("", next(iter(wiki[code])))
if len(table) < 5000 or table.get("DLH") != ("LH", "Lufthansa"):
    raise ValueError("Unvollstaendige Eingabedateien oder geaendertes Datenformat")
target = Path(__file__).resolve().parents[1] / "src/adsb/airlines.json"
lines = [json.dumps(code) + ":" + json.dumps(row, ensure_ascii=False) for code, row in table.items()]
target.write_text("{\n" + ",\n".join(lines) + "\n}\n", encoding="utf-8")
print(len(table), "ICAO,", sum(bool(row[0]) for row in table.values()), "mit IATA")
