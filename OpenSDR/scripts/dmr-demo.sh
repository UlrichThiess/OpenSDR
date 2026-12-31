#!/bin/sh
# Optionaler Neubau auf Little-Endian-Systemen mit einer lokalen Kopie von
# nostar/DroidStar 53aa878632b5e9329e43fab87ecee768312dcc0f.
set -eu
dir=$(cd "${1:?Pfad zum DroidStar-Quellbaum fehlt}/mbe/ambe2" && pwd)
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
c++ -O2 -std=c++17 -I"$dir" scripts/dmr-encode-demo.cpp "$dir"/*.cpp -o "$work/enc"
python3 scripts/dmr-vowels.py > "$work/vowels.raw"
"$work/enc" < "$work/vowels.raw" > "$work/vowels.ambe"
node --input-type=module - "$work/vowels.ambe" <<'JS'
import {readFileSync,writeFileSync} from 'node:fs';
const data=readFileSync(process.argv[2]);
if (data.length!==2*90*9) throw new Error('Unvollstaendige DMR-Testdaten');
writeFileSync('src/dmr/vowels.js',"// Fuenf synthetische Vokale je Zeitschlitz, 90 AMBE+2-Rahmen. Siehe scripts/dmr-vowels.py.\nexport default '"+data.toString('base64')+"';\n");
JS
